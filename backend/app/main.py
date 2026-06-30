import hashlib
import json
import logging
import time
from contextlib import asynccontextmanager
from typing import List, Optional

import redis
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from backend.app.config import REDIS_HOST, REDIS_PORT
from backend.app.database import SessionLocal, Problem, init_db
from backend.app.schemas import ProblemSchema, SearchResponse
from backend.app.search import BM25SearchEngine

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Search engine singleton
search_engine = BM25SearchEngine()

# Redis client initialization with graceful fallback
redis_client: Optional[redis.Redis] = None
try:
    redis_client = redis.Redis(
        host=REDIS_HOST,
        port=REDIS_PORT,
        db=0,
        decode_responses=True,
        socket_connect_timeout=2.0
    )
    # Test connection
    redis_client.ping()
    logger.info(f"Successfully connected to Redis at {REDIS_HOST}:{REDIS_PORT}")
except Exception as e:
    logger.warning(f"Failed to connect to Redis at {REDIS_HOST}:{REDIS_PORT}: {e}. Caching is disabled.")
    redis_client = None


def load_and_index_problems() -> int:
    """Helper to read all problems from SQLite database and build the search index in memory."""
    db: Session = SessionLocal()
    try:
        db_problems = db.query(Problem).all()
        normalized_problems: List[ProblemSchema] = []
        
        for p in db_problems:
            try:
                tags_list = json.loads(p.tags)
            except Exception:
                # Fallback if tags was saved comma-separated
                tags_list = [t.strip() for t in p.tags.split(",") if t.strip()]
                
            normalized_problems.append(ProblemSchema(
                id=p.id,
                title=p.title,
                platform=p.platform,
                difficulty=p.difficulty,
                tags=tags_list,
                url=p.url
            ))
            
        search_engine.build_index(normalized_problems)
        count = len(normalized_problems)
        logger.info(f"In-memory BM25 index built successfully with {count} problems.")
        return count
    except Exception as e:
        logger.error(f"Error loading problems for index: {e}")
        return 0
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize DB schemas on startup
    init_db()
    # Load and build index
    load_and_index_problems()
    yield
    # Shutdown logic (clean up Redis if needed)
    if redis_client:
        redis_client.close()


app = FastAPI(
    title="DSA Search Engine and Aggregator",
    description="A high-performance algorithmic problem search engine with a custom BM25 index",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Strict production configurations would limit this to the frontend origin
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/search", response_model=SearchResponse)
def search_problems(
    query: Optional[str] = Query(None, description="Search query string"),
    platforms: Optional[str] = Query(None, description="Comma-separated platforms, e.g. Codeforces,LeetCode"),
    difficulty: Optional[str] = Query(None, description="Comma-separated difficulties, e.g. Easy,Medium,Hard"),
    limit: int = Query(20, ge=1, le=100, description="Number of results to return"),
    offset: int = Query(0, ge=0, description="Offset for pagination")
):
    start_time = time.perf_counter()
    
    # Normalize list arguments
    platform_list = [p.strip() for p in platforms.split(",")] if platforms else []
    difficulty_list = [d.strip() for d in difficulty.split(",")] if difficulty else []
    
    platform_list = [p for p in platform_list if p]
    difficulty_list = [d for d in difficulty_list if d]
    
    # 1. Cache Key Formulation
    # Sort lists to ensure key uniqueness regardless of input list ordering
    sorted_platforms = ",".join(sorted(platform_list))
    sorted_difficulties = ",".join(sorted(difficulty_list))
    
    cache_key_string = f"q:{query or ''}|p:{sorted_platforms}|d:{sorted_difficulties}|l:{limit}|o:{offset}"
    cache_key_hash = hashlib.md5(cache_key_string.encode("utf-8")).hexdigest()
    redis_key = f"dsa_search:{cache_key_hash}"
    
    # 2. Redis Cache Lookup
    if redis_client:
        try:
            cached_res = redis_client.get(redis_key)
            if cached_res:
                cached_data = json.loads(cached_res)
                query_time_ms = (time.perf_counter() - start_time) * 1000.0
                
                # Update response query time with the actual retrieval time and mark cache hit
                cached_data["query_time_ms"] = query_time_ms
                cached_data["cached"] = True
                return cached_data
        except Exception as e:
            logger.warning(f"Redis cache read error: {e}")
            
    # 3. BM25 Custom Search Engine Query (In-Memory)
    results, total_matches = search_engine.search(
        query=query,
        platforms=platform_list,
        difficulties=difficulty_list,
        limit=limit,
        offset=offset
    )
    
    # 4. Construct Response Schema
    query_time_ms = (time.perf_counter() - start_time) * 1000.0
    response_data = {
        "results": [r.dict() for r in results],
        "total": total_matches,
        "limit": limit,
        "offset": offset,
        "query_time_ms": query_time_ms,
        "cached": False
    }
    
    # 5. Redis Cache Save
    if redis_client:
        try:
            # Set with 1-hour TTL (3600 seconds)
            redis_client.setex(redis_key, 3600, json.dumps(response_data))
        except Exception as e:
            logger.warning(f"Redis cache write error: {e}")
            
    return response_data


@app.post("/api/reindex")
def trigger_reindex():
    """Trigger DB reload and rebuild search index in-memory. Also clears Redis cache."""
    start_time = time.perf_counter()
    count = load_and_index_problems()
    
    # Clear Redis Cache
    if redis_client:
        try:
            keys = redis_client.keys("dsa_search:*")
            if keys:
                redis_client.delete(*keys)
                logger.info(f"Cleared {len(keys)} search cache entries.")
        except Exception as e:
            logger.warning(f"Failed to clear search cache on reindex: {e}")
            
    elapsed_ms = (time.perf_counter() - start_time) * 1000.0
    return {
        "status": "success",
        "problems_indexed": count,
        "duration_ms": elapsed_ms
    }

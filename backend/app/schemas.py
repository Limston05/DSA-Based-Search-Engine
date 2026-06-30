from pydantic import BaseModel, Field
from typing import List, Optional

class ProblemSchema(BaseModel):
    id: str = Field(..., description="Unique platform-prefixed ID, e.g. cf_1800_A or lc_1")
    title: str = Field(..., description="Title of the DSA problem")
    platform: str = Field(..., description="Platform Name (Codeforces or LeetCode)")
    difficulty: str = Field(..., description="Normalized difficulty: Easy, Medium, or Hard")
    tags: List[str] = Field(default_factory=list, description="Associated problem tags/topics")
    url: str = Field(..., description="Direct URL to the problem statement")

    class Config:
        from_attributes = True

class SearchResponse(BaseModel):
    results: List[ProblemSchema]
    total: int
    limit: int
    offset: int
    query_time_ms: float
    cached: bool = False

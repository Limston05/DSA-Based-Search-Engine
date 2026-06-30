from sqlalchemy import create_engine, Column, String, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

DATABASE_URL = "sqlite:///./dsa_problems.db"

engine = create_engine(
    DATABASE_URL, connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

class Problem(Base):
    __tablename__ = "problems"

    id = Column(String, primary_key=True, index=True)  # Format: "cf_contest_index" or "lc_id"
    title = Column(String, nullable=False, index=True)
    platform = Column(String, nullable=False, index=True)  # "Codeforces" or "LeetCode"
    difficulty = Column(String, nullable=False, index=True)  # "Easy", "Medium", "Hard"
    tags = Column(Text, nullable=False)  # Comma-separated or JSON string of tags
    url = Column(String, nullable=False)

def init_db() -> None:
    Base.metadata.create_all(bind=engine)

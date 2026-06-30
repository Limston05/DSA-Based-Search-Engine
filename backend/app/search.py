import math
import re
from typing import List, Dict, Set, Tuple, Optional
from backend.app.schemas import ProblemSchema

# Standard English stop words
STOP_WORDS: Set[str] = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are", "aren't",
    "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but", "by",
    "can't", "cannot", "could", "couldn't", "did", "didn't", "do", "does", "doesn't", "doing", "don't",
    "down", "during", "each", "few", "for", "from", "further", "had", "hadn't", "has", "hasn't", "have",
    "haven't", "having", "he", "he'd", "he'll", "he's", "her", "here", "here's", "hers", "herself",
    "him", "himself", "his", "how", "how's", "i", "i'd", "i'll", "i'm", "i've", "if", "in", "into", "is",
    "isn't", "it", "it's", "its", "itself", "let's", "me", "more", "most", "mustn't", "my", "myself",
    "no", "nor", "not", "of", "off", "on", "once", "only", "or", "other", "ought", "our", "ours",
    "ourselves", "out", "over", "own", "same", "shan't", "she", "she'd", "she'll", "she's", "should",
    "shouldn't", "so", "some", "such", "than", "that", "that's", "the", "their", "theirs", "them",
    "themselves", "then", "there", "there's", "these", "they", "they'd", "they'll", "they're", "they've",
    "this", "those", "through", "to", "too", "under", "until", "up", "very", "was", "wasn't", "we",
    "we'd", "we'll", "we're", "we've", "were", "weren't", "what", "what's", "when", "when's", "where",
    "where's", "which", "while", "who", "who's", "whom", "why", "why's", "with", "won't", "would",
    "wouldn't", "you", "you'd", "you'll", "you're", "you've", "your", "yours", "yourself", "yourselves"
}

class TextProcessor:
    @staticmethod
    def tokenize(text: str) -> List[str]:
        """Split text by non-alphanumeric characters, lowercase them."""
        return re.findall(r"[a-zA-Z0-9]+", text.lower())

    @staticmethod
    def stem(word: str) -> str:
        """A simple, custom rules-based suffix stripper for basic stemming."""
        w = word.strip().lower()
        if len(w) <= 2:
            return w
        
        # 1. Strip plural/third-person suffixes
        if w.endswith("sses"):
            w = w[:-2]
        elif w.endswith("ies"):
            w = w[:-2] + "i"
        elif w.endswith("ss"):
            pass
        elif w.endswith("s") and not w.endswith("us") and not w.endswith("is") and not w.endswith("as"):
            w = w[:-1]
            
        # 2. Strip standard suffixes like eed, ing, ed
        if w.endswith("eed"):
            w = w[:-1]
        elif w.endswith("ing"):
            w = w[:-3]
            if w.endswith("at") or w.endswith("bl") or w.endswith("iz"):
                w += "e"
        elif w.endswith("ed"):
            w = w[:-2]
            if w.endswith("at") or w.endswith("bl") or w.endswith("iz"):
                w += "e"
                
        # 3. Additional suffix stripping (ly, tional, izer)
        if w.endswith("ly"):
            w = w[:-2]
        elif w.endswith("tional"):
            w = w[:-6] + "tion"
        elif w.endswith("izer"):
            w = w[:-1]
            
        return w

    @classmethod
    def process(cls, text: str) -> List[str]:
        """Tokenize, filter stop words, and stem text."""
        tokens = cls.tokenize(text)
        processed = []
        for token in tokens:
            if token not in STOP_WORDS:
                stemmed = cls.stem(token)
                if stemmed:
                    processed.append(stemmed)
        return processed


class BM25SearchEngine:
    def __init__(self, k1: float = 1.5, b: float = 0.75) -> None:
        self.k1 = k1
        self.b = b
        
        # Inverted index structure: token -> {problem_id: term_frequency}
        self.inverted_index: Dict[str, Dict[str, int]] = {}
        
        # Document length mapping: problem_id -> doc_length (number of tokens in title + tags)
        self.doc_lengths: Dict[str, int] = {}
        
        # In-memory database representation: problem_id -> ProblemSchema
        self.problems_map: Dict[str, ProblemSchema] = {}
        
        # Core metadata
        self.avg_doc_length: float = 0.0
        self.total_docs: int = 0
        self.idf: Dict[str, float] = {}

    def build_index(self, problems: List[ProblemSchema]) -> None:
        """Build the in-memory inverted index and precalculate BM25 parameters."""
        self.inverted_index.clear()
        self.doc_lengths.clear()
        self.problems_map.clear()
        self.idf.clear()
        
        self.total_docs = len(problems)
        if self.total_docs == 0:
            self.avg_doc_length = 0.0
            return
            
        total_len = 0
        
        for p in problems:
            self.problems_map[p.id] = p
            
            # Combine Title and Tags for indexing. Double index the Title words to boost title weight.
            # e.g., Title: "Two Sum", Tags: ["Array"] -> "Two Sum Two Sum Array"
            doc_text = p.title + " " + p.title + " " + " ".join(p.tags)
            tokens = TextProcessor.process(doc_text)
            
            doc_len = len(tokens)
            self.doc_lengths[p.id] = doc_len
            total_len += doc_len
            
            # Calculate term frequencies for this document
            for token in tokens:
                if token not in self.inverted_index:
                    self.inverted_index[token] = {}
                self.inverted_index[token][p.id] = self.inverted_index[token].get(p.id, 0) + 1
                
        self.avg_doc_length = total_len / self.total_docs
        
        # Precalculate IDF for all tokens in index
        for token, postings in self.inverted_index.items():
            df = len(postings)
            # Standard BM25 IDF formula with smoothing to avoid negative scores
            self.idf[token] = max(
                0.0001,
                math.log((self.total_docs - df + 0.5) / (df + 0.5) + 1.0)
            )

    def search(
        self,
        query: str,
        platforms: Optional[List[str]] = None,
        difficulties: Optional[List[str]] = None,
        limit: int = 20,
        offset: int = 0
    ) -> Tuple[List[ProblemSchema], int]:
        """Perform ranked BM25 search, filter in linear time, and return paginated results."""
        # 1. Normalize query and get tokens
        query_tokens = TextProcessor.process(query) if query else []
        
        # 2. Score all documents containing any query tokens. If query is empty, score all as 0.0.
        scores: Dict[str, float] = {}
        
        if query_tokens:
            for token in query_tokens:
                if token not in self.inverted_index:
                    continue
                token_idf = self.idf[token]
                postings = self.inverted_index[token]
                
                for prob_id, tf in postings.items():
                    doc_len = self.doc_lengths[prob_id]
                    # BM25 core term scoring formula
                    numerator = tf * (self.k1 + 1.0)
                    denominator = tf + self.k1 * (1.0 - self.b + self.b * (doc_len / self.avg_doc_length))
                    term_score = token_idf * (numerator / denominator)
                    
                    scores[prob_id] = scores.get(prob_id, 0.0) + term_score
        
        # 3. Sort problem IDs by BM25 score. 
        # If query is empty, we keep initial order or sort by problem ID / title.
        if query_tokens:
            sorted_candidates = sorted(scores.items(), key=lambda x: x[1], reverse=True)
            candidate_ids = [cid for cid, _ in sorted_candidates]
        else:
            # Empty query: return all problems sorted by Platform/ID
            candidate_ids = sorted(self.problems_map.keys())

        # 4. Linear filter by platforms and difficulties
        platform_set = set(p.lower() for p in platforms) if platforms else None
        difficulty_set = set(d.lower() for d in difficulties) if difficulties else None
        
        filtered_results: List[ProblemSchema] = []
        
        for prob_id in candidate_ids:
            prob = self.problems_map[prob_id]
            
            if platform_set and prob.platform.lower() not in platform_set:
                continue
            if difficulty_set and prob.difficulty.lower() not in difficulty_set:
                continue
                
            filtered_results.append(prob)
            
        # 5. Paginate results
        total_matches = len(filtered_results)
        paginated_results = filtered_results[offset : offset + limit]
        
        return paginated_results, total_matches

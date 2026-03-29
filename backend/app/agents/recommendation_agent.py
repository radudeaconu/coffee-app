class RecommendationAgent:
    """Recommends menu items based on user preferences and order history."""

    async def recommend(self, user_id: str, context: dict | None = None) -> list[dict]:
        # TODO: Implement with LangChain
        # - Load user order history
        # - Use embeddings to find similar products
        # - Return ranked recommendations
        return [{"product_id": "placeholder", "reason": "Popular in your area"}]

class ChatbotAgent:
    """Customer support chatbot for order inquiries and menu questions."""

    async def chat(self, user_id: str, message: str) -> dict:
        # TODO: Implement with LangChain
        # - Use conversational chain with memory
        # - Access order status, menu data as tools
        # - Handle common queries: order status, menu questions, location hours
        return {"response": "I'm a placeholder chatbot. How can I help you?", "user_id": user_id}

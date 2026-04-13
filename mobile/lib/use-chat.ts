import { useState, useCallback } from "react";
import api from "./api";
import { ChatMessage, ChatApiResponse } from "./chat-types";
import { useUserLocation } from "./location";

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content: "Salut! Sunt Barista AI 👋 Te pot ajuta să alegi din meniu, să-ți recomand ceva pe gustul tău, sau să plasez o comandă. Cu ce te pot ajuta?",
  timestamp: new Date(),
};

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [isLoading, setIsLoading] = useState(false);
  const [suggestedReplies, setSuggestedReplies] = useState<string[]>([
    "Arată meniul", "Recomandă-mi ceva", "Vreau să comand"
  ]);
  const { userCoords } = useUserLocation();

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: "user",
      content: text.trim(),
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);
    setSuggestedReplies([]);

    try {
      const res = await api.post<ChatApiResponse>("/chat/", {
        message: text.trim(),
        user_latitude: userCoords?.latitude ?? null,
        user_longitude: userCoords?.longitude ?? null,
      });
      const data = res.data;
      const assistantMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: data.message,
        products: data.products ?? undefined,
        orderCreated: data.order_created ?? undefined,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, assistantMsg]);
      setSuggestedReplies(data.suggested_replies ?? []);
    } catch (error: any) {
      const errMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: "Ne pare rău, a apărut o eroare. Încearcă din nou.",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errMsg]);
    } finally {
      setIsLoading(false);
    }
  }, [isLoading]);

  const clearChat = useCallback(() => {
    setMessages([WELCOME]);
    setSuggestedReplies(["Arată meniul", "Recomandă-mi ceva", "Vreau să comand"]);
  }, []);

  return { messages, isLoading, suggestedReplies, sendMessage, clearChat };
}

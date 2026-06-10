import { useCallback, useState } from "react";
import api from "./api";
import { ChatApiResponse, ChatMessage, PaymentRequired } from "./chat-types";
import { useUserLocation } from "./location";

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content: "Salut! Sunt Barista AI 👋 Te pot ajuta să alegi din meniu, să-ți recomand ceva pe gustul tău, sau să plasez o comandă. Cu ce te pot ajuta?",
  timestamp: new Date(),
};

export type PaymentOutcome = "success" | "failed" | "cancelled";

type UseChatOptions = {
  onPaymentRequired?: (info: PaymentRequired) => Promise<PaymentOutcome>;
  onPaymentResolved?: (outcome: PaymentOutcome, orderId: string) => void;
};

export function useChat(options: UseChatOptions = {}) {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [isLoading, setIsLoading] = useState(false);
  const [suggestedReplies, setSuggestedReplies] = useState<string[]>([
    "Arată meniul", "Recomandă-mi ceva", "Vreau să comand"
  ]);
  const { userCoords } = useUserLocation();

  const onPaymentRequired = options.onPaymentRequired;
  const onPaymentResolved = options.onPaymentResolved;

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

    let assistantId: string | null = null;
    let paymentInfo: PaymentRequired | null = null;

    try {
      const res = await api.post<ChatApiResponse>("/chat/", {
        message: text.trim(),
        user_latitude: userCoords?.latitude ?? null,
        user_longitude: userCoords?.longitude ?? null,
      });
      const data = res.data;
      assistantId = (Date.now() + 1).toString();
      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: data.message,
        products: data.products ?? undefined,
        orderCreated: data.order_created ?? undefined,
        paymentStatus: data.payment_required ? "pending" : undefined,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, assistantMsg]);
      setSuggestedReplies(data.suggested_replies ?? []);
      paymentInfo = data.payment_required;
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

    // Hand off to Stripe AFTER the assistant message renders, so the user
    // sees the bot's confirmation before the payment sheet pops up.
    if (paymentInfo && onPaymentRequired && assistantId) {
      const outcome = await onPaymentRequired(paymentInfo);
      const finalAssistantId = assistantId;
      setMessages(prev =>
        prev.map(m =>
          m.id === finalAssistantId ? { ...m, paymentStatus: outcome } : m
        )
      );
      onPaymentResolved?.(outcome, paymentInfo.order_id);
    }
  }, [isLoading, userCoords, onPaymentRequired, onPaymentResolved]);

  const clearChat = useCallback(() => {
    setMessages([WELCOME]);
    setSuggestedReplies(["Arată meniul", "Recomandă-mi ceva", "Vreau să comand"]);
  }, []);

  return { messages, isLoading, suggestedReplies, sendMessage, clearChat };
}

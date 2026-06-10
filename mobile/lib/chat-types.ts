export type ChatMessageRole = "user" | "assistant";

export type ProductInfo = {
  id: string;
  name: string;
  price: string;
  category: string;
  image_url: string | null;
};

export type PaymentRequired = {
  order_id: string;
  client_secret: string;
  amount: string;
};

export type ChatMessage = {
  id: string;
  role: ChatMessageRole;
  content: string;
  products?: ProductInfo[];
  orderCreated?: Record<string, any>;
  paymentStatus?: "pending" | "success" | "failed" | "cancelled";
  timestamp: Date;
};

export type ChatApiResponse = {
  conversation_id: string;
  message: string;
  suggested_replies: string[] | null;
  products: ProductInfo[] | null;
  order_created: Record<string, any> | null;
  payment_required: PaymentRequired | null;
};

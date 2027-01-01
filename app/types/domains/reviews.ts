/** Отзыв о выполненном заказе (POST /tenant/reviews — лента отзывов точки). */
export interface OrderReviewInput {
  orderId: string;
  /** 1–5 звёзд. */
  rating: number;
  /** Необязательный текст (backend: ≤1000 символов). */
  text?: string;
  customerName?: string;
  /** Гостевой токен заказа (customerAccessToken) — гость без JWT. */
  orderAccessToken?: string;
}
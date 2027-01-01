/** QR-стол: результат публичного разрешения токена (GET /tenant/tables/qr/:token). */
export interface TableQrContext {
  tableId: string;
  /** Метка стола («Стол 7») — уходит в заказ как tableLabel. */
  label: string;
}
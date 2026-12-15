import type { AvailabilityResponse, CreateBookingPayload, PublicService } from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = Array.isArray(body?.message) ? body.message.join(", ") : body?.message;
    throw new Error(msg ?? "Có lỗi xảy ra, vui lòng thử lại");
  }
  return body as T;
}

export const bookingApi = {
  getServices: () => request<PublicService[]>("/services"),
  getAvailability: (date: string) =>
    request<AvailabilityResponse>(`/availability?date=${encodeURIComponent(date)}`),
  createBooking: (data: CreateBookingPayload) =>
    request("/bookings", { method: "POST", body: JSON.stringify(data) }),
};
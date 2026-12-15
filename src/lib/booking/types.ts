export type PublicService = {
  id: number;
  name: string;
  description: string | null;
  price: number;
};

export type AvailabilityResponse = {
  date: string;
  isWorkingDay: boolean;
  staffs: { id: number; name: string; avatarUrl: string | null }[];
  slots: { time: string; availableStaffIds: number[] }[];
};

export type CreateBookingPayload = {
  date: string; // YYYY-MM-DD
  slot: string; // HH:MM
  staffId: number;
  serviceIds: number[];
  customerName: string;
  phone: string;
};
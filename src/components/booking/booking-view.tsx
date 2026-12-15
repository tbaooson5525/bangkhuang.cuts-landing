import * as z from "zod";
import { isValidPhoneNumber } from "react-phone-number-input";

const schema = z.object({
  customerName: z.string().trim().min(1, "Vui lòng nhập họ tên"),
  phone: z.string().refine(isValidPhoneNumber, {
    message: "Vui lòng nhập đúng số điện thoại",
  }),
  date: z.string().min(1, "Vui lòng chọn ngày"),
  slot: z.string().min(1, "Vui lòng chọn giờ"),
  staffId: z.number({ error: "Vui lòng chọn nhân viên" }),
  serviceIds: z.array(z.number()).min(1, "Vui lòng chọn ít nhất 1 dịch vụ"),
});

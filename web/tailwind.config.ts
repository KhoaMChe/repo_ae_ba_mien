import type { Config } from "tailwindcss";

/**
 * Hệ thiết kế theo phong cách cổng thông tin hành chính: nền sáng, dải đỏ sẫm, màu chủ đạo xanh
 * dương đậm, viền mảnh, bo góc nhỏ, chữ lớn. Tất cả cặp màu chữ/nền đạt WCAG AA (≥ 4.5:1).
 * Không dùng Quốc huy hay nhận diện của cơ quan nhà nước.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontSize: {
        sm: ["1rem", { lineHeight: "1.5rem" }],
        base: ["1.125rem", { lineHeight: "1.7rem" }],
        lg: ["1.25rem", { lineHeight: "1.8rem" }],
        xl: ["1.5rem", { lineHeight: "2rem" }],
        "2xl": ["1.75rem", { lineHeight: "2.25rem" }],
      },
      colors: {
        ink: "#1a1a1a",
        ink2: "#454a52",
        line: "#c6ccd4",
        page: "#f3f4f6",
        band: "#9e1b1e", // dải đỏ sẫm đầu trang
        gold: "#c9a227",
        brand: { DEFAULT: "#0b3d7a", dark: "#072a55", soft: "#e8eef7" },
        ok: { DEFAULT: "#1d6b35", soft: "#eaf4ec", ink: "#14532d" },
        stop: { DEFAULT: "#9e1b1e", soft: "#fbeaea", ink: "#7a1416" },
        warn: { DEFAULT: "#a15c00", soft: "#fff6e0", ink: "#6b3f00" },
      },
      borderRadius: { DEFAULT: "4px", md: "4px", lg: "6px" },
      minHeight: { tap: "3.25rem" },
      maxWidth: { page: "60rem" },
    },
  },
  plugins: [],
};
export default config;

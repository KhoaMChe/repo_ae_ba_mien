import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { SwRegister } from "@/components/SwRegister";
import "./globals.css";

export const metadata: Metadata = {
  title: "Trợ lý chuẩn bị hồ sơ thủ tục hành chính",
  description:
    "Tra cứu theo nhu cầu: thủ tục cần thực hiện, thành phần hồ sơ, trình tự tại nơi tiếp nhận, phí và căn cứ pháp lý.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b3d7a" };

const NAV = [
  { href: "/", label: "Trang chủ" },
  { href: "/tro-ly", label: "Tra cứu" },
  { href: "/doi-chieu", label: "Đối chiếu" },
  { href: "/huong-dan", label: "Hướng dẫn" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-white focus:p-2"
        >
          Bỏ qua, đến nội dung chính
        </a>

        <div className="no-print bg-band text-white">
          <p className="mx-auto max-w-page px-4 py-1.5 text-sm">
            Sản phẩm thử nghiệm của sinh viên, không phải cổng thông tin của cơ quan nhà nước.
          </p>
        </div>

        <header className="no-print border-b-4 border-gold bg-white">
          <div className="mx-auto flex max-w-page items-center gap-3 px-4 py-4">
            <svg aria-hidden="true" viewBox="0 0 40 40" className="h-11 w-11 shrink-0">
              <rect width="40" height="40" rx="4" fill="#0b3d7a" />
              <rect x="11" y="8" width="18" height="24" rx="1.5" fill="#fff" />
              <path d="M14.5 15h11M14.5 19.5h11M14.5 24h7" stroke="#0b3d7a" strokeWidth="2" />
            </svg>
            <Link href="/" className="no-underline">
              <span className="block text-lg font-bold uppercase leading-tight tracking-wide text-brand-dark sm:text-xl">
                Trợ lý chuẩn bị hồ sơ
              </span>
              <span className="block text-sm text-ink2">Tra cứu thủ tục hành chính theo nhu cầu</span>
            </Link>
          </div>
          <nav aria-label="Điều hướng chính" className="bg-brand">
            <ul className="mx-auto flex max-w-page overflow-x-auto whitespace-nowrap px-2">
              {NAV.map((n) => (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    className="block px-3 py-2.5 text-base font-semibold max-sm:text-sm text-white no-underline hover:bg-brand-dark hover:text-white"
                  >
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        <main id="main" className="mx-auto w-full max-w-page flex-1 px-4 py-5">
          {children}
        </main>

        <footer className="no-print mt-8 border-t-4 border-gold bg-brand-dark text-white">
          <div className="mx-auto grid max-w-page gap-4 px-4 py-6 text-sm sm:grid-cols-2">
            <div>
              <p className="font-bold uppercase tracking-wide">Trợ lý chuẩn bị hồ sơ</p>
              <p>Sản phẩm dự thi HUIT SSIIC 2026 và HUIT Data Science Challenge 2026.</p>
              <p>Nhóm AE ba miền – Khoa Công nghệ Thông tin, Trường Đại học Công Thương TP. Hồ Chí Minh.</p>
            </div>
            <div>
              <p>
                Dữ liệu tham khảo từ Cổng Dịch vụ công Quốc gia và văn bản quy phạm pháp luật, kiểm tra ngày
                03/12/2026.
              </p>
              <p>Hệ thống không thu thập số định danh cá nhân, không lưu ảnh giấy tờ, không nộp hồ sơ thay.</p>
              <p className="mt-2">
                <Link href="/huong-dan" className="text-white">
                  Hướng dẫn sử dụng
                </Link>
                {" · "}
                <Link href="/admin" className="text-white">
                  Quản trị nội dung
                </Link>
              </p>
            </div>
          </div>
        </footer>
        <SwRegister />
      </body>
    </html>
  );
}

import { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import warehouseGoodsImg from '../assets/images/warehouse_goods_illustration_1796894105300.jpg';
import type { AuthUser } from '../types/warehouse';

interface LoginViewProps {
  hasUsers: boolean;
  checkingStatus: boolean;
  initialNotice?: string;
  onLogin: (username: string, password: string) => Promise<void>;
  onSetupFirstAdmin: (
    username: string,
    fullName: string,
    password: string
  ) => Promise<void>;
}

type LoginTab = 'login' | 'tasks';

function deriveDisplayName(username: string): string {
  const clean = username
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  if (!clean || clean.toLowerCase() === 'admin') return 'Admin Gudang';
  return clean;
}

function WarehouseGoodsFallbackSvg() {
  return (
    <svg
      viewBox="0 0 420 320"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Ilustrasi rak penyimpanan, kardus stok, palet, dan scanner gudang"
      className="w-full max-w-[390px] h-auto mx-auto select-none"
    >
      {/* Storage Rack Uprights (Isometric) */}
      <path d="M56 76 L56 260" stroke="#18181B" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M98 92 L98 282" stroke="#18181B" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M242 28 L242 192" stroke="#18181B" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M284 44 L284 214" stroke="#18181B" strokeWidth="3.2" strokeLinecap="round" />

      {/* Rack Cross Braces */}
      <line x1="56" y1="110" x2="98" y2="176" stroke="#18181B" strokeWidth="1.6" />
      <line x1="98" y1="126" x2="56" y2="160" stroke="#18181B" strokeWidth="1.6" />
      <line x1="56" y1="184" x2="98" y2="248" stroke="#18181B" strokeWidth="1.6" />
      <line x1="98" y1="200" x2="56" y2="236" stroke="#18181B" strokeWidth="1.6" />

      {/* Shelf Levels (Top, Middle, Bottom) */}
      <path d="M56 98 L242 36 L284 52 L98 114 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.1" strokeLinejoin="round" />
      <path d="M56 170 L242 108 L284 124 L98 186 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.1" strokeLinejoin="round" />
      <path d="M56 242 L242 180 L284 196 L98 258 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.1" strokeLinejoin="round" />

      {/* Top Shelf Boxes */}
      {/* Box 1 (Left) */}
      <g>
        <path d="M72 64 L112 51 L142 62 L142 96 L102 109 L72 98 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M72 64 L102 75 L142 62" stroke="#18181B" strokeWidth="1.7" />
        <path d="M102 75 L102 109" stroke="#18181B" strokeWidth="1.7" />
        <path d="M90 58 L120 69 L120 82 L113 84 L113 71 L83 60 Z" fill="#E87C52" stroke="#18181B" strokeWidth="1.2" strokeLinejoin="round" />
      </g>
      {/* Box 2 (Middle) */}
      <g>
        <path d="M148 39 L190 25 L220 36 L220 71 L178 85 L148 74 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M148 39 L178 50 L220 36" stroke="#18181B" strokeWidth="1.7" />
        <path d="M178 50 L178 85" stroke="#18181B" strokeWidth="1.7" />
        <path d="M206 53 L214 50 L214 63 L206 66 Z" fill="#E87C52" stroke="#18181B" strokeWidth="1.1" />
        <line x1="186" y1="68" x2="186" y2="78" stroke="#18181B" strokeWidth="1.5" />
        <line x1="190" y1="67" x2="190" y2="77" stroke="#18181B" strokeWidth="1" />
        <line x1="194" y1="65" x2="194" y2="75" stroke="#18181B" strokeWidth="2" />
      </g>
      {/* Box 3 (Right) */}
      <g>
        <path d="M224 14 L256 4 L282 14 L282 46 L250 56 L224 46 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M224 14 L250 24 L282 14" stroke="#18181B" strokeWidth="1.7" />
        <path d="M250 24 L250 56" stroke="#18181B" strokeWidth="1.7" />
      </g>

      {/* Middle Shelf Boxes */}
      <g>
        <path d="M84 134 L124 121 L154 132 L154 167 L114 180 L84 169 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M84 134 L114 145 L154 132" stroke="#18181B" strokeWidth="1.7" />
        <path d="M114 145 L114 180" stroke="#18181B" strokeWidth="1.7" />
        <text x="90" y="164" fill="#18181B" fontSize="9.5" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">STOK</text>
      </g>
      <g>
        <path d="M162 108 L206 94 L236 105 L236 140 L192 154 L162 143 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M162 108 L192 119 L236 105" stroke="#18181B" strokeWidth="1.7" />
        <path d="M192 119 L192 154" stroke="#18181B" strokeWidth="1.7" />
        <path d="M180 102 L210 113 L210 125 L203 127 L203 115 L173 104 Z" fill="#E87C52" stroke="#18181B" strokeWidth="1.2" strokeLinejoin="round" />
      </g>

      {/* Bottom Shelf Boxes */}
      <g>
        <path d="M90 206 L136 191 L166 202 L166 238 L120 253 L90 242 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M90 206 L120 217 L166 202" stroke="#18181B" strokeWidth="1.7" />
        <path d="M120 217 L120 253" stroke="#18181B" strokeWidth="1.7" />
        <line x1="130" y1="229" x2="130" y2="241" stroke="#18181B" strokeWidth="1.6" />
        <line x1="135" y1="227" x2="135" y2="239" stroke="#18181B" strokeWidth="1.1" />
        <line x1="140" y1="226" x2="140" y2="238" stroke="#18181B" strokeWidth="2.1" />
        <line x1="146" y1="224" x2="146" y2="236" stroke="#18181B" strokeWidth="1.3" />
      </g>
      <g>
        <path d="M174 178 L218 164 L248 175 L248 210 L204 224 L174 213 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M174 178 L204 189 L248 175" stroke="#18181B" strokeWidth="1.7" />
        <path d="M204 189 L204 224" stroke="#18181B" strokeWidth="1.7" />
        <path d="M234 191 L242 188 L242 201 L234 204 Z" fill="#E87C52" stroke="#18181B" strokeWidth="1.1" />
      </g>

      {/* Foreground Wooden Pallet with Stacked Boxes & Scanner */}
      <g transform="translate(228 192)">
        {/* Pallet base */}
        <path d="M6 72 L76 48 L142 74 L72 98 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M6 72 L6 82 L72 108 L142 84 L142 74" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M72 98 L72 108" stroke="#18181B" strokeWidth="2" />
        <line x1="26" y1="84" x2="26" y2="90" stroke="#18181B" strokeWidth="2" />
        <line x1="50" y1="93" x2="50" y2="99" stroke="#18181B" strokeWidth="2" />
        <line x1="98" y1="91" x2="98" y2="97" stroke="#18181B" strokeWidth="2" />
        <line x1="120" y1="83" x2="120" y2="89" stroke="#18181B" strokeWidth="2" />

        {/* Back box on pallet */}
        <path d="M44 26 L82 14 L118 28 L118 62 L80 74 L44 60 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M44 26 L80 40 L118 28" stroke="#18181B" strokeWidth="1.7" />
        <path d="M80 40 L80 74" stroke="#18181B" strokeWidth="1.7" />

        {/* Front box on pallet */}
        <path d="M14 38 L52 26 L88 40 L88 76 L50 88 L14 74 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <path d="M14 38 L50 52 L88 40" stroke="#18181B" strokeWidth="1.7" />
        <path d="M50 52 L50 88" stroke="#18181B" strokeWidth="1.7" />
        <path d="M30 33 L64 46 L64 56 L57 58 L57 48 L23 35 Z" fill="#E87C52" stroke="#18181B" strokeWidth="1.2" strokeLinejoin="round" />

        {/* Small handheld barcode scanner resting on front box */}
        <path
          d="M52 29 L68 23 L75 27 L64 33 L66 41 L58 43 L56 34 Z"
          fill="#FFFFFF"
          stroke="#18181B"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function LoginView({
  hasUsers,
  checkingStatus,
  initialNotice,
  onLogin,
  onSetupFirstAdmin,
}: LoginViewProps) {
  const [tab, setTab] = useState<LoginTab>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(initialNotice || '');
  const [imgFailed, setImgFailed] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser || cleanUser.length < 3) {
      setError('Username minimal 3 karakter.');
      return;
    }
    if (!password) {
      setError('Password wajib diisi.');
      return;
    }

    if (!checkingStatus && !hasUsers && password.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      if (!checkingStatus && !hasUsers) {
        await onSetupFirstAdmin(
          cleanUser,
          deriveDisplayName(cleanUser),
          password
        );
      } else {
        await onLogin(cleanUser, password);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk. Periksa kembali username dan password Anda.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white text-zinc-900 flex flex-col">
      {/* Full-Width Clean Editorial Top Bar — Zero right-corner icons/logos */}
      <header className="border-b border-[#EAE6E0] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 grid grid-cols-2 sm:grid-cols-[1fr_auto_1fr] items-center gap-4">
          <span className="font-display text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0">
            GudangLaju
          </span>

          <nav
            aria-label="Navigasi Login"
            className="flex items-center justify-end sm:justify-center gap-6 sm:gap-8 text-sm font-medium text-zinc-500"
          >
            <button
              type="button"
              onClick={() => setTab('login')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                tab === 'login'
                  ? 'text-zinc-900 font-semibold border-b-2 border-[#E87C52]'
                  : 'hover:text-zinc-900'
              }`}
            >
              Masuk Gudang
            </button>
            <button
              type="button"
              onClick={() => setTab('tasks')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                tab === 'tasks'
                  ? 'text-zinc-900 font-semibold border-b-2 border-[#E87C52]'
                  : 'hover:text-zinc-900'
              }`}
            >
              Tugas Admin
            </button>
          </nav>

          <div className="hidden sm:block" aria-hidden="true" />
        </div>
      </header>

      {/* Full-Screen Centered 2-Column Editorial Split */}
      <main className="flex-1 flex items-center justify-center px-6 sm:px-10 py-10 sm:py-14">
        <div className="w-full max-w-[920px] mx-auto grid grid-cols-1 md:grid-cols-2 gap-10 lg:gap-16 items-center justify-items-center">
          {/* Left Column: Centered Warehouse Admin Login Form */}
          <div className="w-full max-w-[360px] mx-auto">
              {tab === 'login' ? (
                <div>
                  <h1 className="font-display text-3xl sm:text-[32px] font-bold tracking-tight text-zinc-900 leading-[1.2] [text-wrap:balance]">
                    Kelola Stok Gudang,{' '}
                    <span className="font-editorial text-[#E87C52] font-semibold">
                      Lebih Terkendali.
                    </span>
                  </h1>

                  <p className="mt-3 text-sm text-zinc-500 leading-relaxed">
                    Masuk sebagai admin atau staff gudang untuk mencatat barang masuk &amp; keluar, memproses retur, dan memantau stok harian.
                  </p>

                  {checkingStatus ? (
                    <div className="mt-7 flex items-center gap-2.5 text-sm text-zinc-500">
                      <Loader2 className="w-4 h-4 animate-spin text-[#E87C52]" />
                      <span>Menyiapkan akses gudang...</span>
                    </div>
                  ) : (
                    <form onSubmit={handleAuthSubmit} className="mt-6 space-y-3.5">
                      <div>
                        <label
                          htmlFor="login-username"
                          className="block text-xs font-semibold text-zinc-700 mb-1"
                        >
                          Username
                        </label>
                        <input
                          id="login-username"
                          type="text"
                          required
                          autoComplete="username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="Masukkan username"
                          className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAF9F7] border border-[#EAE6E0] rounded-xl placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E87C52]/15 focus:border-[#E87C52] transition-colors"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="login-password"
                          className="block text-xs font-semibold text-zinc-700 mb-1"
                        >
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="login-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Masukkan password"
                            className="w-full pl-3.5 pr-10 py-2.5 text-sm text-zinc-900 bg-[#FAF9F7] border border-[#EAE6E0] rounded-xl placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E87C52]/15 focus:border-[#E87C52] transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={
                              showPassword
                                ? 'Sembunyikan password'
                                : 'Lihat password'
                            }
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {error && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{error}</span>
                        </div>
                      )}

                      <div className="pt-1.5">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="inline-flex items-center justify-center gap-2 px-7 py-2.5 rounded-xl bg-[#E87C52] hover:bg-[#D76B42] text-white shadow-xs disabled:opacity-50 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                        >
                          {submitting && (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          )}
                          <span>Masuk Gudang</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-zinc-900">
                      Ruang Lingkup{' '}
                      <span className="font-editorial text-[#E87C52] font-semibold">
                        Admin Gudang
                      </span>
                    </h2>
                    <p className="mt-1.5 text-sm text-zinc-500 leading-relaxed">
                      Seluruh aktivitas operasional gudang dicatat otomatis atas nama petugas yang login.
                    </p>
                  </div>

                  <div className="space-y-3.5 pt-2.5 border-t border-[#EAE6E0]">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900">
                        01. Kontrol Stok &amp; Inventaris SKU
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500 leading-relaxed">
                        Pantau jumlah fisik SKU, lokasi rak, batas minimum, dan cetak label barcode.
                      </p>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900">
                        02. Mutasi Masuk, Keluar &amp; Retur Barang
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500 leading-relaxed">
                        Catat barang masuk supplier, pengeluaran pesanan, serta retur kondisi layak maupun karantina.
                      </p>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900">
                        03. Stock Opname, Analisis ABC &amp; Re-Stok PO
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500 leading-relaxed">
                        Audit selisih fisik, evaluasi kelas ABC, dan hitung kebutuhan order ulang bulanan.
                      </p>
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setTab('login')}
                      className="inline-flex items-center justify-center px-6 py-2.5 rounded-xl bg-[#FFF3ED] text-[#E87C52] border border-[#F8D8CA] hover:bg-[#E87C52] hover:text-white text-sm font-semibold transition-colors"
                    >
                      Kembali ke Masuk Gudang
                    </button>
                  </div>
                </div>
              )}
            </div>

          {/* Right Column: Crisp Editorial Warehouse Goods Illustration */}
          <div className="w-full max-w-[460px] mx-auto flex items-center justify-center">
            {!imgFailed ? (
              <img
                src={warehouseGoodsImg}
                alt="Ilustrasi rak penyimpanan, kardus stok, palet, dan scanner barang gudang"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-auto max-h-[380px] object-contain mix-blend-multiply select-none"
              />
            ) : (
              <WarehouseGoodsFallbackSvg />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export type { AuthUser };

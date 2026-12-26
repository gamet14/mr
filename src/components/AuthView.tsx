import { useState, type FormEvent } from 'react';
import { Lock, Mail, ShieldCheck, User, ArrowRight } from 'lucide-react';
import { apiRequest, setAuthToken, type PublicBrandInfo } from '../lib/api.ts';
import type { UserAccount } from '../shared/types.ts';

interface AuthViewProps {
  brand: PublicBrandInfo;
  onAuthenticated: (user: UserAccount) => void;
}

export function AuthView({ brand, onAuthenticated }: AuthViewProps) {
  const isFirstRun = brand.setup.needsInitialAdminSetup;
  const [name, setName] = useState('Carlos Mendoza');
  const [email, setEmail] = useState('admin@multirent.pa');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [heroFailed, setHeroFailed] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isFirstRun) {
      if (password.length < 6) {
        setError('La contraseña maestra debe tener al menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }
    }
    setLoading(true);
    try {
      const endpoint = isFirstRun ? '/api/auth/claim-admin' : '/api/auth/login';
      const payload = isFirstRun ? { name, email, password } : { email, password };
      const res = await apiRequest<{ token: string; user: UserAccount }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      <div className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12 bg-white border-r border-slate-200">
        <div>
          <div className="flex items-center gap-3.5">
            {!logoFailed && brand.company.logoUrl ? (
              <img
                src={brand.company.logoUrl}
                alt={brand.company.commercialName}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-12 h-12 rounded-lg object-cover border border-slate-200 bg-white"
              />
            ) : (
              <div
                className="w-12 h-12 rounded-lg flex items-center justify-center font-display font-bold text-white text-lg"
                style={{ backgroundColor: brand.company.primaryColor || '#0F172A' }}
              >
                MR
              </div>
            )}
            <div>
              <h1 className="font-display font-bold text-xl tracking-tight text-slate-900">
                {brand.company.commercialName} ERP
              </h1>
              <p className="text-xs text-slate-500">
                {brand.company.legalName} · RUC {brand.company.ruc} DV {brand.company.dv}
              </p>
            </div>
          </div>

          <div className="mt-10 max-w-md">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              {isFirstRun
                ? 'Activación Inicial de Administrador'
                : 'Acceso al Sistema Operativo y Financiero'}
            </h2>
            <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
              {isFirstRun
                ? 'Define la contraseña maestra del Administrador para inicializar el control de sucursales, inventario, contratos y facturación en Panamá.'
                : 'Ingresa con tus credenciales corporativas asignadas para acceder a tus sucursales y módulos autorizados.'}
            </p>

            {error && (
              <div className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              {isFirstRun && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Nombre del Administrador
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
                      placeholder="Nombre completo"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Correo corporativo
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
                    placeholder="usuario@multirent.pa"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {isFirstRun ? 'Nueva contraseña maestra' : 'Contraseña'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
                    placeholder="Mínimo 6 caracteres"
                  />
                </div>
              </div>

              {isFirstRun && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Confirmar contraseña maestra
                  </label>
                  <div className="relative">
                    <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
                      placeholder="Repite la contraseña"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 px-4 rounded-lg font-medium text-sm text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: brand.company.primaryColor || '#0F172A' }}
              >
                <span>
                  {loading
                    ? 'Verificando...'
                    : isFirstRun
                      ? 'Activar Administrador e Ingresar'
                      : 'Iniciar Sesión'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>República de Panamá · Zona horaria America/Panama</span>
          <span className="font-mono">Moneda B/. / USD · ITBMS 7%</span>
        </div>
      </div>

      <div className="hidden lg:flex lg:col-span-7 relative overflow-hidden bg-slate-900">
        {!heroFailed ? (
          <img
            src="/src/assets/images/equip_excavator_1798321238029.jpg"
            alt="Patio de maquinaria MULTI RENT Panamá"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="w-full h-full object-cover opacity-85"
          />
        ) : (
          <div className="w-full h-full bg-slate-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/45 to-slate-950/30" />
        <div className="absolute bottom-12 left-12 right-12 max-w-2xl text-white">
          <p className="text-xs font-medium tracking-wide text-amber-400">
            Control Operativo Multi-Sucursal · Panamá, Chiriquí y Colón
          </p>
          <h3 className="mt-2 font-display text-3xl font-bold tracking-tight text-balance">
            Maquinaria pesada, vehículos, equipos y herramientas bajo control total.
          </h3>
          <div className="mt-6 grid grid-cols-3 gap-6 border-t border-white/15 pt-5">
            <div>
              <p className="text-xs text-slate-300">Inventario dual</p>
              <p className="mt-1 text-sm font-semibold">Serializado y por lotes</p>
            </div>
            <div>
              <p className="text-xs text-slate-300">Facturación fiscal</p>
              <p className="mt-1 text-sm font-semibold">Prefijo MR · ITBMS 7%</p>
            </div>
            <div>
              <p className="text-xs text-slate-300">Control de acceso</p>
              <p className="mt-1 text-sm font-semibold">4 roles y permisos por sucursal</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import {
  useEffect,
  useRef,
  useState,
  type FormEvent as ReactFormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, Eye, EyeOff, HelpCircle, Loader2, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShinyButton } from "@/components/ui/shiny-button";
import { apiPost } from "@/lib/api";
import { loginWithGoogle, logoutFirebase } from "@/lib/firebase";
import { errMsg } from "@/lib/format";
import { useMe } from "@/lib/hooks";
import { beginSession } from "@/lib/session";
import type { UserOut } from "@/lib/types";
import GlassyOtpCard, {
  type PendingOtpSignup,
  type VerifiedOtpResult,
} from "@/components/GlassyOtpCard";
import RotatingText from "@/components/RotatingText";
import { useSystemEntry } from "@/components/SystemEntrySplash";
import { cn } from "@/lib/utils";

const GMAIL_DOMAIN_REGEX = /@(gmail|googlemail)\.com$/i;

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export default function Login() {
  const me = useMe();
  const nav = useNavigate();
  const { startEntrySplash } = useSystemEntry();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [nome, setNome] = useState("");
  const [confirmaSenha, setConfirmaSenha] = useState("");
  const [showSenha, setShowSenha] = useState(false);
  const [showConfirmaSenha, setShowConfirmaSenha] = useState(false);
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [erro, setErro] = useState("");
  const [googleLoading, setGoogleLoading] = useState(false);
  const [signupChecking, setSignupChecking] = useState(false);
  const [pendingOtpSignup, setPendingOtpSignup] = useState<PendingOtpSignup | null>(null);
  const [completingOtpSignup, setCompletingOtpSignup] = useState(false);

  const reduceMotion = useReducedMotion();
  const logoRotateXRaw = useMotionValue(0);
  const logoRotateYRaw = useMotionValue(0);
  const logoScaleRaw = useMotionValue(1);
  const logoSpring = { stiffness: 210, damping: 18, mass: 0.75 };
  const logoRotateX = useSpring(logoRotateXRaw, logoSpring);
  const logoRotateY = useSpring(logoRotateYRaw, logoSpring);
  const logoScale = useSpring(logoScaleRaw, { stiffness: 240, damping: 20 });

  const handleLogoMove = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (reduceMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const py = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    logoRotateYRaw.set(px * 34);
    logoRotateXRaw.set(-py * 34);
    logoScaleRaw.set(1.07);
  };

  const handleLogoEnter = () => {
    if (reduceMotion) return;
    logoScaleRaw.set(1.07);
  };

  const handleLogoLeave = () => {
    logoRotateXRaw.set(0);
    logoRotateYRaw.set(0);
    logoScaleRaw.set(1);
  };

  // Efeito 3D suave e brilho acompanhando o cursor no card
  const cardTiltRef = useRef<HTMLDivElement>(null);
  const cardSurfaceRef = useRef<HTMLDivElement>(null);
  const cardTiltTarget = useRef({ rx: 0, ry: 0 });
  const cardTiltCurrent = useRef({ rx: 0, ry: 0 });
  const cardTiltRaf = useRef<number | null>(null);
  const [cardHovered, setCardHovered] = useState(false);

  useEffect(() => {
    return () => {
      if (cardTiltRaf.current !== null) {
        window.cancelAnimationFrame(cardTiltRaf.current);
      }
    };
  }, []);

  const runCardTiltLoop = () => {
    if (cardTiltRaf.current !== null) return;
    const step = () => {
      const el = cardTiltRef.current;
      if (!el) {
        cardTiltRaf.current = null;
        return;
      }
      const dx = cardTiltTarget.current.rx - cardTiltCurrent.current.rx;
      const dy = cardTiltTarget.current.ry - cardTiltCurrent.current.ry;

      if (Math.abs(dx) < 0.02 && Math.abs(dy) < 0.02) {
        cardTiltCurrent.current.rx = cardTiltTarget.current.rx;
        cardTiltCurrent.current.ry = cardTiltTarget.current.ry;
        if (cardTiltTarget.current.rx === 0 && cardTiltTarget.current.ry === 0) {
          el.style.transform = "";
        } else {
          el.style.transform = `perspective(1400px) rotateX(${cardTiltCurrent.current.rx.toFixed(2)}deg) rotateY(${cardTiltCurrent.current.ry.toFixed(2)}deg)`;
        }
        cardTiltRaf.current = null;
        return;
      }

      cardTiltCurrent.current.rx += dx * 0.1;
      cardTiltCurrent.current.ry += dy * 0.1;
      el.style.transform = `perspective(1400px) rotateX(${cardTiltCurrent.current.rx.toFixed(2)}deg) rotateY(${cardTiltCurrent.current.ry.toFixed(2)}deg)`;
      cardTiltRaf.current = window.requestAnimationFrame(step);
    };
    cardTiltRaf.current = window.requestAnimationFrame(step);
  };

  const handleCardMouseMove = (event: ReactMouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (cardSurfaceRef.current) {
      cardSurfaceRef.current.style.setProperty("--mx", `${x.toFixed(1)}px`);
      cardSurfaceRef.current.style.setProperty("--my", `${y.toFixed(1)}px`);
    }
    setCardHovered(true);
    if (reduceMotion) return;
    const px = Math.max(-0.5, Math.min(0.5, x / Math.max(1, rect.width) - 0.5));
    const py = Math.max(-0.5, Math.min(0.5, y / Math.max(1, rect.height) - 0.5));
    cardTiltTarget.current = { rx: -py * 5.2, ry: px * 5.2 };
    runCardTiltLoop();
  };

  const handleCardMouseLeave = () => {
    setCardHovered(false);
    cardTiltTarget.current = { rx: 0, ry: 0 };
    runCardTiltLoop();
  };

  // Mutation for standard email/password login
  const loginMut = useMutation({
    mutationFn: (body: { email: string; senha: string }) => apiPost<UserOut>("/auth/login", body),
    onSuccess: async () => {
      startEntrySplash();
      await beginSession();
      nav("/", { replace: true });
    },
    onError: (e) => setErro(errMsg(e, "Falha ao entrar")),
  });

  // Mutation for signup (Criar Conta)
  const signupMut = useMutation({
    mutationFn: (body: {
      nome: string;
      email: string;
      senha: string;
      otpVerified?: boolean;
      otpVerifiedAt?: string;
    }) => apiPost<UserOut>("/auth/signup", body),
    onSuccess: async () => {
      setPendingOtpSignup(null);
      startEntrySplash();
      await beginSession();
      nav("/", { replace: true });
    },
    onError: (e) => setErro(errMsg(e, "Falha ao criar conta")),
  });

  // Mutation for Google login synchronization
  const googleMut = useMutation({
    mutationFn: (body: {
      email: string;
      nome: string;
      uid: string;
      otpVerified?: boolean;
      otpVerifiedAt?: string;
    }) => apiPost<UserOut>("/auth/google", body),
    onSuccess: async () => {
      setPendingOtpSignup(null);
      startEntrySplash();
      await beginSession();
      nav("/", { replace: true });
    },
    onError: (e) => setErro(errMsg(e, "Falha ao autenticar com Google")),
  });

  if (me.data && !pendingOtpSignup) return <Navigate to="/" replace />;

  const handleLoginSubmit = (e: ReactFormEvent) => {
    e.preventDefault();
    setErro("");
    if (!email.trim() || !senha) {
      setErro("Informe o e-mail e a senha.");
      return;
    }
    loginMut.mutate({ email: email.trim(), senha });
  };

  const handleSignupSubmit = async (e: ReactFormEvent) => {
    e.preventDefault();
    setErro("");
    const cleanNome = nome.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanNome || !cleanEmail || !senha) {
      setErro("Preencha todos os campos obrigatórios.");
      return;
    }
    if (senha.length < 6) {
      setErro("A senha deve conter ao menos 6 caracteres.");
      return;
    }
    if (senha !== confirmaSenha) {
      setErro("A confirmação de senha não confere.");
      return;
    }

    // Cadastros com @gmail.com exigem apenas o código de 4 dígitos enviado por e-mail
    // (sem janela do Google nem confirmação no celular). Demais e-mails entram diretamente.
    if (GMAIL_DOMAIN_REGEX.test(cleanEmail)) {
      setSignupChecking(true);
      try {
        const check = await apiPost<{ exists: boolean; isSystemAdmin: boolean }>(
          "/auth/signup/check",
          { email: cleanEmail }
        );
        if (check.exists) {
          setErro("Já existe uma conta cadastrada com este e-mail.");
          return;
        }
        setPendingOtpSignup({
          source: "signup",
          email: cleanEmail,
          nome: cleanNome,
          senha,
          isSystemAdmin: check.isSystemAdmin,
        });
      } catch (err) {
        setErro(errMsg(err, "Não foi possível validar o e-mail informado."));
      } finally {
        setSignupChecking(false);
      }
      return;
    }

    signupMut.mutate({ nome: cleanNome, email: cleanEmail, senha });
  };

  const handleGoogleLogin = async () => {
    setErro("");
    setGoogleLoading(true);
    try {
      const gUser = await loginWithGoogle();
      if (!gUser.email) {
        setErro("Não foi possível obter o e-mail da conta Google selecionada.");
        return;
      }

      const check = await apiPost<{
        exists: boolean;
        ativo: boolean;
        isSystemAdmin: boolean;
      }>("/auth/google/check", { email: gUser.email });

      if (check.exists) {
        if (!check.ativo) {
          await logoutFirebase();
          setErro("Sua conta está inativa. Solicite reativação ao administrador da DGP.");
          return;
        }
        googleMut.mutate({ email: gUser.email, nome: gUser.name, uid: gUser.user.uid });
        return;
      }

      const idToken = await gUser.user.getIdToken();
      setPendingOtpSignup({
        source: "google",
        email: gUser.email,
        nome: gUser.name,
        uid: gUser.user.uid,
        idToken,
        isSystemAdmin: check.isSystemAdmin,
      });
    } catch (err: any) {
      console.warn("Google sign-in exception:", err);
      if (err?.code === "auth/popup-closed-by-user") {
        setErro("Login cancelado: janela do Google fechada antes de concluir.");
      } else if (err?.code === "auth/popup-blocked") {
        setErro("O navegador bloqueou o popup de login do Google. Permita popups para este site.");
      } else {
        setErro(err?.message || "Não foi possível conectar com o Google no momento.");
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleCancelOtp = async () => {
    const wasGoogle = pendingOtpSignup?.source === "google";
    setPendingOtpSignup(null);
    setErro("");
    if (wasGoogle) {
      await logoutFirebase();
    }
  };

  const handleCompleteOtp = async (verified: VerifiedOtpResult) => {
    if (!pendingOtpSignup) return;
    setCompletingOtpSignup(true);
    try {
      if (pendingOtpSignup.source === "signup") {
        await signupMut.mutateAsync({
          nome: pendingOtpSignup.nome,
          email: pendingOtpSignup.email,
          senha: pendingOtpSignup.senha || "",
          otpVerified: true,
          otpVerifiedAt: verified.verifiedAt,
        });
      } else {
        await googleMut.mutateAsync({
          email: pendingOtpSignup.email,
          nome: pendingOtpSignup.nome,
          uid: pendingOtpSignup.uid || "",
          otpVerified: true,
          otpVerifiedAt: verified.verifiedAt,
        });
      }
    } catch {
      // erro já tratado nos callbacks onError das mutations
    } finally {
      setCompletingOtpSignup(false);
    }
  };

  const isPending =
    loginMut.isPending ||
    signupMut.isPending ||
    googleMut.isPending ||
    googleLoading ||
    signupChecking;

  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.15fr_1fr] bg-[#03060C] overflow-hidden">
      {/* 1. LADO ESQUERDO: Apresentação e Identidade Institucional */}
      <section className="relative z-10 hidden overflow-hidden lg:flex lg:flex-col lg:justify-between p-12 xl:p-16 bg-[#050A14]">
        {/* Imagem de fundo do bombeiro com blur e gradiente institucional */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
          <img
            src="/assets/aistudio/download_7723d736.jpg"
            alt="Bombeiro Militar do CBMMT em ação operacional"
            className="size-full scale-[1.08] object-cover object-center opacity-40 mix-blend-luminosity filter blur-[10px] contrast-115 brightness-90"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(to right, rgba(5,10,20,0.28) 0%, rgba(5,10,20,0.52) 48%, rgba(3,6,12,0.92) 84%, #03060C 100%)",
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#03060C]/85 via-transparent to-[#03060C]/60" />
        </div>

        {/* Top Header: Logo CBMMT com fade-in e slide-up suave */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 flex w-full items-center justify-center gap-4 sm:gap-5"
        >
          <motion.img
            src="/cbmmt-logo.png"
            alt="Emblema do Corpo de Bombeiros Militar de Mato Grosso"
            onPointerEnter={handleLogoEnter}
            onPointerMove={handleLogoMove}
            onPointerLeave={handleLogoLeave}
            onPointerCancel={handleLogoLeave}
            style={{
              transformPerspective: 700,
              rotateX: logoRotateX,
              rotateY: logoRotateY,
              scale: logoScale,
            }}
            className="size-20 sm:size-24 lg:size-[104px] shrink-0 cursor-pointer select-none will-change-transform drop-shadow-[0_8px_24px_rgba(220,38,38,0.58)] hover:drop-shadow-[0_14px_32px_rgba(220,38,38,0.72)] transition-[filter] duration-300"
            data-testid="login-logo"
          />
          <span className="font-heading text-3xl sm:text-4xl font-extrabold tracking-wider text-white">
            CBMMT
          </span>
          <div className="h-10 sm:h-12 w-px bg-white/35 self-center" />
          <div className="leading-tight text-slate-200 text-left">
            <p className="text-xs sm:text-sm font-medium tracking-wide">Corpo de Bombeiros</p>
            <p className="text-xs sm:text-sm font-medium tracking-wide">Militar de Mato Grosso</p>
          </div>
        </motion.div>

        {/* Central Content */}
        <div className="relative z-10 max-w-lg py-6 sm:py-8">
          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="mb-3 border-[#494e55] text-xs font-semibold uppercase tracking-[0.22em] text-blue-400"
          >
            Diretoria de Gestão de Pessoas · DGP
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="font-heading text-3xl sm:text-4xl xl:text-[2.6rem] font-extrabold leading-[1.14] tracking-tight text-white"
          >
            Gerenciamento de<br />
            Bombeiros Militares<br />
            Temporários
          </motion.h1>
          <motion.p
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 0.5, delay: 0.28, ease: [0.16, 1, 0.3, 1] }
            }
            className="mt-4 sm:mt-5 max-w-md text-sm sm:text-[15px] leading-[1.75] text-slate-300"
          >
            <span>Controle integrado de </span>
            <RotatingText
              texts={["Efetivo", "Contratos", "Desligamentos", "Relatórios"]}
              effect="slide"
              direction="down"
              highlight
              highlightColor="#182335"
              staggerFrom="last"
              staggerDuration={0.038}
              mainClassName="mx-1 inline-flex items-baseline align-baseline rounded-md border border-blue-500/35 px-2 py-[1px] font-heading text-xs sm:text-[13px] font-bold leading-snug tracking-normal text-white shadow-sm"
              splitLevelClassName="overflow-hidden"
              rotationInterval={3800}
              blur={6}
              pauseOnHover
            />
            <span> em um único sistema, com indicadores calculados a partir dos registros oficiais.</span>
          </motion.p>
        </div>

        {/* Bottom Footer: Selo de Segurança */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.46, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10"
        >
          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-1.5 text-xs font-medium text-emerald-300 backdrop-blur-md shadow-sm">
            <ShieldCheck className="size-3.5 shrink-0 text-emerald-400" />
            <span className="tracking-wide text-emerald-200/90">
              Acesso seguro com auditoria de operações
            </span>
          </div>
        </motion.div>
      </section>

      {/* 2. LADO DIREITO: Painel de Login */}
      <section className="relative z-10 flex items-center justify-center p-6 sm:p-10 overflow-y-auto bg-[radial-gradient(ellipse_at_top_right,rgba(37,99,235,0.12),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(185,28,28,0.10),transparent_50%),#03060C]">
        <AnimatePresence mode="wait">
          {pendingOtpSignup ? (
            <GlassyOtpCard
              key="gmail-otp-card"
              pending={pendingOtpSignup}
              onCancel={() => void handleCancelOtp()}
              onContinue={handleCompleteOtp}
              continuing={completingOtpSignup}
            />
          ) : (
            <motion.div
              key="login-auth-card"
              initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -12, scale: 0.985 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
              className="relative z-10 w-full max-w-md"
            >
              <div ref={cardTiltRef} className="relative will-change-transform">
                {/* Halo luminoso suave atrás do vidro para evidenciar a translucidez e o desfoque */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-6 -z-10 overflow-visible"
                >
                  <div className="absolute -top-6 -right-4 h-44 w-44 rounded-full bg-blue-500/25 blur-3xl" />
                  <div className="absolute -bottom-8 -left-6 h-44 w-44 rounded-full bg-rose-600/20 blur-3xl" />
                </div>

                <div
                  ref={cardSurfaceRef}
                  className="relative overflow-hidden rounded-2xl border border-white/[0.22] bg-[radial-gradient(125%_110%_at_12%_0%,rgba(255,255,255,0.14)_0%,rgba(148,163,184,0.05)_38%,transparent_68%),linear-gradient(155deg,rgba(255,255,255,0.09)_0%,rgba(15,23,42,0.32)_52%,rgba(9,14,28,0.42)_100%)] p-7 sm:p-9 shadow-[0_28px_72px_-18px_rgba(0,0,0,0.78),inset_0_1px_0_0_rgba(255,255,255,0.34),inset_0_-1px_0_0_rgba(255,255,255,0.08),inset_1px_0_0_0_rgba(255,255,255,0.12)] backdrop-blur-2xl backdrop-saturate-150 ring-1 ring-white/[0.08]"
                  data-testid="login-form"
                >
                  {/* Reflexo diagonal sutil simulando superfície de vidro */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,rgba(255,255,255,0.10)_0%,rgba(255,255,255,0.02)_28%,transparent_54%,rgba(255,255,255,0.03)_100%)]"
                  />

                  {/* Reflexo de luz sutil seguindo o cursor */}
                  <div
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute inset-0 bg-[radial-gradient(360px_circle_at_var(--mx,-999px)_var(--my,-999px),rgba(147,197,253,0.16),transparent_65%)] transition-opacity duration-500",
                      cardHovered ? "opacity-100" : "opacity-0"
                    )}
                  />

                  {/* Linha de reflexo especular na borda superior */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
                  />

                  <div className="relative z-10 space-y-6">
                  {/* Card Header */}
                  <div className="relative z-10">
                    <h2 className="font-heading text-2xl font-extrabold tracking-tight text-white">
                      {mode === "login" ? "Acessar Sistema" : "Criar Nova Conta"}
                    </h2>
                  </div>

                  {/* Seletor de Abas */}
                  <div
                    role="tablist"
                    aria-label="Modo de acesso"
                    onKeyDown={(e) => {
                      if (e.key === "ArrowRight" || e.key === "End") {
                        e.preventDefault();
                        setMode("signup");
                        setErro("");
                      } else if (e.key === "ArrowLeft" || e.key === "Home") {
                        e.preventDefault();
                        setMode("login");
                        setErro("");
                      }
                    }}
                    className="relative z-10 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.12] bg-[#040812]/50 p-1 backdrop-blur-md shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)]"
                  >
                    <button
                      id="tab-login"
                      type="button"
                      role="tab"
                      aria-selected={mode === "login"}
                      aria-controls="panel-login"
                      onClick={() => {
                        setMode("login");
                        setErro("");
                      }}
                      className={cn(
                        "relative z-10 flex h-9 items-center justify-center rounded-lg text-xs font-semibold transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 active:scale-[0.98]",
                        mode === "login"
                          ? "text-white"
                          : "text-slate-400 hover:text-slate-200"
                      )}
                      data-testid="tab-login"
                    >
                      {mode === "login" && (
                        <motion.span
                          layoutId="login-mode-pill"
                          aria-hidden="true"
                          transition={
                            reduceMotion
                              ? { duration: 0 }
                              : { type: "spring", stiffness: 420, damping: 32, mass: 0.8 }
                          }
                          className="absolute inset-0 rounded-lg border border-blue-300/30 bg-gradient-to-b from-blue-500/90 to-blue-600/90 shadow-[0_6px_20px_-6px_rgba(37,99,235,0.65),inset_0_1px_0_rgba(255,255,255,0.32)]"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        <LogIn className="size-3.5 shrink-0" />
                        <span>Entrar</span>
                      </span>
                    </button>
                    <button
                      id="tab-signup"
                      type="button"
                      role="tab"
                      aria-selected={mode === "signup"}
                      aria-controls="panel-signup"
                      onClick={() => {
                        setMode("signup");
                        setErro("");
                      }}
                      className={cn(
                        "relative z-10 flex h-9 items-center justify-center rounded-lg text-xs font-semibold transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 active:scale-[0.98]",
                        mode === "signup"
                          ? "text-white"
                          : "text-slate-400 hover:text-slate-200"
                      )}
                      data-testid="tab-signup"
                    >
                      {mode === "signup" && (
                        <motion.span
                          layoutId="login-mode-pill"
                          aria-hidden="true"
                          transition={
                            reduceMotion
                              ? { duration: 0 }
                              : { type: "spring", stiffness: 420, damping: 32, mass: 0.8 }
                          }
                          className="absolute inset-0 rounded-lg border border-blue-300/30 bg-gradient-to-b from-blue-500/90 to-blue-600/90 shadow-[0_6px_20px_-6px_rgba(37,99,235,0.65),inset_0_1px_0_rgba(255,255,255,0.32)]"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        <UserPlus className="size-3.5 shrink-0" />
                        <span>Criar Conta</span>
                      </span>
                    </button>
                  </div>

                  {/* Formulários */}
                  <AnimatePresence mode="wait" initial={false}>
                    {mode === "login" ? (
                      <motion.div
                        key="login-panel"
                        id="panel-login"
                        role="tabpanel"
                        aria-labelledby="tab-login"
                        initial={reduceMotion ? false : { opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={reduceMotion ? undefined : { opacity: 0, x: -10 }}
                        transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="relative z-10 space-y-5"
                      >
                      {/* Botão Entrar com Google minimalista */}
                      <button
                        type="button"
                        onClick={handleGoogleLogin}
                        disabled={isPending}
                        className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-transparent px-3.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/20 hover:bg-white/[0.04] hover:text-white active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                        data-testid="google-login-button"
                      >
                        {googleLoading || googleMut.isPending ? (
                          <Loader2 className="size-3.5 animate-spin text-slate-400" />
                        ) : (
                          <GoogleIcon className="size-3.5 shrink-0 opacity-90" />
                        )}
                        <span>
                          {googleLoading || googleMut.isPending
                            ? "Conectando com Google..."
                            : "Entrar com Google"}
                        </span>
                      </button>

                      {/* Divisor */}
                      <div className="flex items-center gap-3">
                        <div className="h-px flex-1 bg-white/10" />
                        <span className="text-[11px] font-medium text-slate-400">
                          ou entre com e-mail e senha
                        </span>
                        <div className="h-px flex-1 bg-white/10" />
                      </div>

                      <form onSubmit={handleLoginSubmit} className="space-y-4">
                        {/* Campo E-mail */}
                        <div className="space-y-1.5">
                          <Label htmlFor="email" className="text-xs font-medium text-slate-300">
                            E-mail
                          </Label>
                          <Input
                            id="email"
                            type="email"
                            autoComplete="username"
                            placeholder="usuario@cbmmt.mt.gov.br"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="h-11 rounded-xl border-white/12 bg-[#040812]/70 px-3.5 text-sm text-white placeholder:text-slate-500 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/25 transition-all"
                            data-testid="login-email-input"
                          />
                        </div>

                        {/* Campo Senha com Ícone de Olho */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label htmlFor="senha" className="text-xs font-medium text-slate-300">
                              Senha
                            </Label>
                            <button
                              type="button"
                              onClick={() => setForgotModalOpen(true)}
                              className="text-xs font-medium text-blue-400 hover:text-blue-300 hover:underline transition-colors cursor-pointer"
                              data-testid="forgot-password-link"
                            >
                              Esqueceu a senha?
                            </button>
                          </div>
                          <div className="relative">
                            <Input
                              id="senha"
                              type={showSenha ? "text" : "password"}
                              autoComplete="current-password"
                              placeholder="••••••••"
                              value={senha}
                              onChange={(e) => setSenha(e.target.value)}
                              className="h-11 rounded-xl border-white/12 bg-[#040812]/70 pl-3.5 pr-11 text-sm text-white placeholder:text-slate-500 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/25 transition-all"
                              data-testid="login-password-input"
                            />
                            <button
                              type="button"
                              onClick={() => setShowSenha((prev) => !prev)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors p-1 cursor-pointer"
                              title={showSenha ? "Ocultar senha" : "Exibir senha"}
                              aria-label={showSenha ? "Ocultar senha" : "Exibir senha"}
                            >
                              {showSenha ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                            </button>
                          </div>
                        </div>

                        {erro && (
                          <div
                            className="flex items-start gap-2 rounded-xl bg-red-500/15 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 animate-rise"
                            data-testid="login-error"
                          >
                            <AlertCircle className="size-4 shrink-0 mt-0.5 text-red-400" />
                            <span>{erro}</span>
                          </div>
                        )}

                        {/* Botão Principal com ShinyButton (efeito de luz na borda) */}
                        <ShinyButton
                          type="submit"
                          className="flex h-11 w-full items-center justify-center rounded-xl px-4 py-0 text-sm font-semibold"
                          disabled={isPending}
                          data-testid="login-submit-button"
                        >
                          <LogIn className="size-4 shrink-0" />
                          <span>{loginMut.isPending ? "Entrando..." : "Entrar"}</span>
                        </ShinyButton>
                      </form>
                      </motion.div>
                    ) : (
                      <motion.form
                        key="signup-panel"
                        id="panel-signup"
                        role="tabpanel"
                        aria-labelledby="tab-signup"
                        onSubmit={handleSignupSubmit}
                        initial={reduceMotion ? false : { opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={reduceMotion ? undefined : { opacity: 0, x: 10 }}
                        transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="relative z-10 space-y-3.5"
                      >
                      <div className="space-y-1">
                        <Label htmlFor="signup-nome" className="text-xs font-medium text-slate-300">
                          Nome completo
                        </Label>
                        <Input
                          id="signup-nome"
                          type="text"
                          placeholder="Ex.: João Silva"
                          value={nome}
                          onChange={(e) => setNome(e.target.value)}
                          className="h-10 rounded-xl border-white/12 bg-[#040812]/70 px-3.5 text-sm text-white placeholder:text-slate-500 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/25 transition-all"
                          data-testid="signup-name-input"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="signup-email" className="text-xs font-medium text-slate-300">
                          E-mail
                        </Label>
                        <Input
                          id="signup-email"
                          type="email"
                          placeholder="usuario@cbmmt.mt.gov.br"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="h-10 rounded-xl border-white/12 bg-[#040812]/70 px-3.5 text-sm text-white placeholder:text-slate-500 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/25 transition-all"
                          data-testid="signup-email-input"
                        />
                        {GMAIL_DOMAIN_REGEX.test(email.trim()) && (
                          <p className="pt-0.5 text-xs font-medium text-blue-400">
                            Enviaremos um código de 4 dígitos para confirmar este Gmail.
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="signup-senha" className="text-xs font-medium text-slate-300">
                          Senha
                        </Label>
                        <div className="relative">
                          <Input
                            id="signup-senha"
                            type={showSenha ? "text" : "password"}
                            placeholder="Mínimo de 6 caracteres"
                            value={senha}
                            onChange={(e) => setSenha(e.target.value)}
                            className="h-10 rounded-xl border-white/12 bg-[#040812]/70 pl-3.5 pr-11 text-sm text-white placeholder:text-slate-500 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/25 transition-all"
                            data-testid="signup-password-input"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSenha((prev) => !prev)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors p-1 cursor-pointer"
                            title={showSenha ? "Ocultar senha" : "Exibir senha"}
                            aria-label={showSenha ? "Ocultar senha" : "Exibir senha"}
                          >
                            {showSenha ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="signup-confirma" className="text-xs font-medium text-slate-300">
                          Confirmar senha
                        </Label>
                        <div className="relative">
                          <Input
                            id="signup-confirma"
                            type={showConfirmaSenha ? "text" : "password"}
                            placeholder="Repita a senha"
                            value={confirmaSenha}
                            onChange={(e) => setConfirmaSenha(e.target.value)}
                            className="h-10 rounded-xl border-white/12 bg-[#040812]/70 pl-3.5 pr-11 text-sm text-white placeholder:text-slate-500 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/25 transition-all"
                            data-testid="signup-password-confirm"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmaSenha((prev) => !prev)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors p-1 cursor-pointer"
                            title={showConfirmaSenha ? "Ocultar senha" : "Exibir senha"}
                            aria-label={showConfirmaSenha ? "Ocultar senha" : "Exibir senha"}
                          >
                            {showConfirmaSenha ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                          </button>
                        </div>
                      </div>

                      {erro && (
                        <div
                          className="flex items-start gap-2 rounded-xl bg-red-500/15 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 animate-rise"
                          data-testid="login-error"
                        >
                          <AlertCircle className="size-4 shrink-0 mt-0.5 text-red-400" />
                          <span>{erro}</span>
                        </div>
                      )}

                      <ShinyButton
                        type="submit"
                        className="flex h-11 w-full items-center justify-center rounded-xl px-4 py-0 text-sm font-semibold"
                        disabled={isPending}
                        data-testid="signup-submit-button"
                      >
                        <UserPlus className="size-4 shrink-0" />
                        <span>
                          {signupChecking
                            ? "Verificando e-mail..."
                            : signupMut.isPending
                            ? "Criando conta..."
                            : GMAIL_DOMAIN_REGEX.test(email.trim())
                            ? "Enviar código de 4 dígitos"
                            : "Criar minha conta"}
                        </span>
                      </ShinyButton>
                      </motion.form>
                    )}
                  </AnimatePresence>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Modal Dialog: Esqueceu a Senha */}
      <Dialog open={forgotModalOpen} onOpenChange={setForgotModalOpen}>
        <DialogContent className="glass-dialog max-w-md rounded-2xl border p-6 text-slate-200">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="grid size-10 place-items-center rounded-xl bg-blue-500/15 ring-1 ring-blue-500/35">
                <HelpCircle className="size-5 text-blue-400" />
              </div>
              <div>
                <DialogTitle className="font-heading text-lg font-bold text-white">
                  Recuperação de Acesso
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-400">
                  Instruções para redefinição de credenciais institucionais
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-3.5 py-3 text-xs leading-relaxed text-slate-300">
            <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 p-3 text-slate-200">
              <strong className="block font-semibold text-white mb-1">
                Acesso via Google (Gmail institucional):
              </strong>
              Se a sua conta foi conectada via Google, você não precisa de senha. Basta clicar no
              botão <strong className="text-white">Entrar com Google</strong> na tela inicial.
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-slate-300">
              <strong className="block font-semibold text-white mb-1">
                Contas locais (E-mail e Senha):
              </strong>
              A redefinição de senhas de operadores locais é gerenciada pela Diretoria de Gestão de Pessoas (DGP). Solicite ao administrador responsável para redefinir temporariamente o seu acesso na aba de Configurações e Usuários.
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="button"
              onClick={() => setForgotModalOpen(false)}
              className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-5 h-9"
            >
              Compreendi
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

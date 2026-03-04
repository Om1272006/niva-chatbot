import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { StarField } from "@/components/StarField";
import { Mail, Lock, User, Eye, EyeOff, ArrowRight } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";

const Auth = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const navigate = useNavigate();
  const { signInWithGoogle } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) {
      toast({ title: "Please agree to the Terms & Conditions", variant: "destructive" });
      return;
    }
    if (!form.email || !form.password || (!isLogin && !form.name)) {
      toast({ title: "Please fill in all fields", variant: "destructive" });
      return;
    }
    try {
      if (isLogin) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password,
        });
        if (error || !data.user) {
          toast({ title: error?.message || "Authentication failed", variant: "destructive" });
          return;
        }
        localStorage.setItem("niva_user_id", data.user.id);
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: { data: { name: form.name } },
        });
        if (error || !data.user) {
          toast({ title: error?.message || "Sign up failed", variant: "destructive" });
          return;
        }
        localStorage.setItem("niva_user_id", data.user.id);
      }

      toast({ title: isLogin ? "Login successful!" : "Account created!" });
      navigate("/");
    } catch (err) {
      console.error(err);
      toast({ title: "Something went wrong. Please try again.", variant: "destructive" });
    }
  };

  const update = (key: string, value: string) => setForm((p) => ({ ...p, [key]: value }));

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background px-4">
      <StarField />

      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md"
      >
        {/* Logo */}
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gradient-primary">Niva AI</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLogin ? "Welcome back" : "Create your account"}
          </p>
        </div>

        {/* Card */}
        <div className="glass-panel rounded-2xl p-6">
          {/* Tabs */}
          <div className="mb-6 flex rounded-xl bg-secondary p-1">
            {["Login", "Sign Up"].map((label, i) => {
              const active = i === 0 ? isLogin : !isLogin;
              return (
                <button
                  key={label}
                  onClick={() => setIsLogin(i === 0)}
                  className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
                    active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <div className="relative">
                <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Full name"
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                  className="w-full rounded-xl border border-border bg-secondary/50 py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>
            )}

            <div className="relative">
              <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="email"
                placeholder="Email address"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
                className="w-full rounded-xl border border-border bg-secondary/50 py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                value={form.password}
                onChange={(e) => update("password", e.target.value)}
                className="w-full rounded-xl border border-border bg-secondary/50 py-3 pl-10 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {/* Consent checkbox */}
            <div className="flex items-start gap-3 rounded-xl border border-border bg-secondary/30 p-3">
              <Checkbox
                id="terms"
                checked={agreed}
                onCheckedChange={(v) => setAgreed(v === true)}
                className="mt-0.5 border-muted-foreground data-[state=checked]:border-primary data-[state=checked]:bg-primary"
              />
              <label htmlFor="terms" className="text-xs leading-relaxed text-muted-foreground cursor-pointer">
                I agree to the{" "}
                <Link to="/terms" className="text-primary underline underline-offset-2 hover:text-accent">
                  Terms & Conditions
                </Link>{" "}
                and consent to my data being used to improve and train the Niva AI system.
              </label>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              disabled={!agreed}
            >
              {isLogin ? "Log In" : "Create Account"}
              <ArrowRight size={16} />
            </button>
          </form>

          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/40 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              Continue with Google
            </button>
            {isLogin && (
              <button
                type="button"
                onClick={async () => {
                  if (!form.email) {
                    toast({ title: "Enter your email first", variant: "destructive" });
                    return;
                  }
                  const { error } = await supabase.auth.signInWithOtp({
                    email: form.email,
                    options: { emailRedirectTo: window.location.origin },
                  });
                  if (error) {
                    toast({ title: error.message, variant: "destructive" });
                  } else {
                    toast({ title: "Magic link sent to your email." });
                  }
                }}
                className="w-full text-xs text-primary underline underline-offset-2"
              >
                Or sign in with magic link
              </button>
            )}
          </div>

          {isLogin && (
            <p className="mt-4 text-center text-xs text-muted-foreground">
              <button className="text-primary hover:underline">Forgot password?</button>
            </p>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default Auth;

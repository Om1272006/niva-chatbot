import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { StarField } from "@/components/StarField";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, BarChart3, Brain, Clock, MousePointerClick, TrendingUp, Users } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, Area, AreaChart,
} from "recharts";

const COLORS = [
  "hsl(217, 91%, 60%)",
  "hsl(142, 70%, 49%)",
  "hsl(270, 70%, 62%)",
  "hsl(38, 92%, 55%)",
  "hsl(199, 89%, 48%)",
];

interface Stats {
  totalConversations: number;
  totalMessages: number;
  totalInteractions: number;
  modelPreferences: { name: string; value: number }[];
  interactionTypes: { name: string; value: number }[];
  avgResponseTimes: { name: string; avg: number }[];
  dailyActivity: { date: string; messages: number }[];
  bestModelPicks: { name: string; value: number }[];
}

const Analytics = () => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const [convRes, msgRes, intRes] = await Promise.all([
        supabase.from("conversations").select("*"),
        supabase.from("messages").select("*"),
        supabase.from("user_interactions").select("*"),
      ]);

      const conversations = convRes.data || [];
      const messages = msgRes.data || [];
      const interactions = intRes.data || [];

      // Model preferences from interactions
      const modelCounts: Record<string, number> = {};
      interactions.forEach((i) => {
        if (i.model_selected) modelCounts[i.model_selected] = (modelCounts[i.model_selected] || 0) + 1;
      });

      // Interaction types
      const typeCounts: Record<string, number> = {};
      interactions.forEach((i) => {
        typeCounts[i.interaction_type] = (typeCounts[i.interaction_type] || 0) + 1;
      });

      // Avg response times per model
      const modelTimes: Record<string, { total: number; count: number }> = {};
      messages.forEach((m) => {
        if (m.model && m.response_time_ms) {
          if (!modelTimes[m.model]) modelTimes[m.model] = { total: 0, count: 0 };
          modelTimes[m.model].total += m.response_time_ms;
          modelTimes[m.model].count += 1;
        }
      });

      // Best model picks
      const bestCounts: Record<string, number> = {};
      messages.forEach((m) => {
        if (m.is_best && m.model) bestCounts[m.model] = (bestCounts[m.model] || 0) + 1;
      });

      // Daily activity (last 14 days)
      const dailyMap: Record<string, number> = {};
      messages.forEach((m) => {
        const day = m.created_at.split("T")[0];
        dailyMap[day] = (dailyMap[day] || 0) + 1;
      });
      const sortedDays = Object.entries(dailyMap)
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-14)
        .map(([date, messages]) => ({ date: date.slice(5), messages }));

      setStats({
        totalConversations: conversations.length,
        totalMessages: messages.length,
        totalInteractions: interactions.length,
        modelPreferences: Object.entries(modelCounts).map(([name, value]) => ({ name, value })),
        interactionTypes: Object.entries(typeCounts).map(([name, value]) => ({ name, value })),
        avgResponseTimes: Object.entries(modelTimes).map(([name, { total, count }]) => ({
          name,
          avg: Math.round(total / count),
        })),
        dailyActivity: sortedDays,
        bestModelPicks: Object.entries(bestCounts).map(([name, value]) => ({ name, value })),
      });
    } catch (err) {
      console.error("Failed to fetch analytics", err);
    } finally {
      setLoading(false);
    }
  };

  const StatCard = ({ icon: Icon, label, value }: { icon: any; label: string; value: number }) => (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-2xl p-5"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15">
          <Icon size={18} className="text-primary" />
        </div>
        <div>
          <p className="text-2xl font-bold text-foreground">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </div>
    </motion.div>
  );

  const ChartCard = ({ title, children, delay = 0 }: { title: string; children: React.ReactNode; delay?: number }) => (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="glass-panel rounded-2xl p-5"
    >
      <h3 className="mb-4 text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </motion.div>
  );

  const customTooltipStyle = {
    backgroundColor: "hsl(228, 18%, 7%)",
    border: "1px solid hsl(225, 15%, 18%)",
    borderRadius: "12px",
    padding: "8px 12px",
    fontSize: "12px",
    color: "hsl(215, 20%, 90%)",
  };

  if (loading) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-background">
        <StarField />
        <div className="relative z-10 flex items-center gap-2 text-muted-foreground">
          <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
            <BarChart3 size={20} />
          </motion.div>
          Loading analytics...
        </div>
      </div>
    );
  }

  if (!stats) return null;

  return (
    <div className="relative min-h-screen bg-background">
      <StarField />

      <div className="relative z-10 mx-auto max-w-6xl px-4 py-8">
        {/* Header */}
        <div className="mb-8 flex items-center gap-4">
          <Link
            to="/"
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft size={16} /> Back to Chat
          </Link>
          <div className="ml-auto">
            <h1 className="text-xl font-bold text-gradient-primary">Analytics Dashboard</h1>
            <p className="text-xs text-muted-foreground">User behavior & model performance</p>
          </div>
        </div>

        {/* Stat cards */}
        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          <StatCard icon={Users} label="Conversations" value={stats.totalConversations} />
          <StatCard icon={Brain} label="Total Messages" value={stats.totalMessages} />
          <StatCard icon={MousePointerClick} label="Interactions" value={stats.totalInteractions} />
          <StatCard icon={TrendingUp} label="Models Compared" value={stats.avgResponseTimes.length} />
        </div>

        {/* Charts */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Daily Activity */}
          <ChartCard title="Daily Message Activity" delay={0.1}>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={stats.dailyActivity}>
                <defs>
                  <linearGradient id="activityGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(217, 91%, 60%)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="hsl(217, 91%, 60%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(225, 15%, 14%)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "hsl(215, 12%, 45%)" }} />
                <YAxis tick={{ fontSize: 11, fill: "hsl(215, 12%, 45%)" }} />
                <Tooltip contentStyle={customTooltipStyle} />
                <Area type="monotone" dataKey="messages" stroke="hsl(217, 91%, 60%)" fill="url(#activityGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Model Preferences Pie */}
          <ChartCard title="Model Preferences" delay={0.2}>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={stats.modelPreferences.length ? stats.modelPreferences : [{ name: "No data", value: 1 }]}
                  cx="50%" cy="50%"
                  innerRadius={50} outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {(stats.modelPreferences.length ? stats.modelPreferences : [{ name: "No data", value: 1 }]).map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={customTooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              {stats.modelPreferences.map((m, i) => (
                <div key={m.name} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <div className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                  {m.name}
                </div>
              ))}
            </div>
          </ChartCard>

          {/* Avg Response Times */}
          <ChartCard title="Avg Response Time (ms)" delay={0.3}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={stats.avgResponseTimes}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(225, 15%, 14%)" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: "hsl(215, 12%, 45%)" }} />
                <YAxis tick={{ fontSize: 11, fill: "hsl(215, 12%, 45%)" }} />
                <Tooltip contentStyle={customTooltipStyle} />
                <Bar dataKey="avg" radius={[6, 6, 0, 0]}>
                  {stats.avgResponseTimes.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Interaction Types */}
          <ChartCard title="Interaction Types" delay={0.4}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={stats.interactionTypes} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(225, 15%, 14%)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "hsl(215, 12%, 45%)" }} />
                <YAxis dataKey="name" type="category" tick={{ fontSize: 10, fill: "hsl(215, 12%, 45%)" }} width={90} />
                <Tooltip contentStyle={customTooltipStyle} />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} fill="hsl(199, 89%, 48%)" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Best Model Picks */}
          <ChartCard title="Best Response Selections" delay={0.5}>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={stats.bestModelPicks.length ? stats.bestModelPicks : [{ name: "No data", value: 1 }]}
                  cx="50%" cy="50%"
                  outerRadius={80}
                  dataKey="value"
                  label={({ name, percent }) => stats.bestModelPicks.length ? `${name} ${(percent * 100).toFixed(0)}%` : ""}
                >
                  {(stats.bestModelPicks.length ? stats.bestModelPicks : [{ name: "No data", value: 1 }]).map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={customTooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Clock icon card for avg time */}
          <ChartCard title="Performance Overview" delay={0.6}>
            <div className="flex flex-col items-center justify-center h-[220px] gap-3">
              <Clock size={32} className="text-primary" />
              <p className="text-3xl font-bold text-foreground">
                {stats.avgResponseTimes.length
                  ? (stats.avgResponseTimes.reduce((a, b) => a + b.avg, 0) / stats.avgResponseTimes.length / 1000).toFixed(1)
                  : "0"}s
              </p>
              <p className="text-xs text-muted-foreground">Average response time across all models</p>
              <div className="mt-2 flex gap-4">
                {stats.avgResponseTimes.slice(0, 3).map((m, i) => (
                  <div key={m.name} className="text-center">
                    <p className="text-sm font-semibold" style={{ color: COLORS[i] }}>{(m.avg / 1000).toFixed(1)}s</p>
                    <p className="text-xs text-muted-foreground">{m.name}</p>
                  </div>
                ))}
              </div>
            </div>
          </ChartCard>
        </div>
      </div>
    </div>
  );
};

export default Analytics;

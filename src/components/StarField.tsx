import { motion, AnimatePresence } from "framer-motion";
import { useMemo, useState, useEffect, useCallback } from "react";

const STAR_COUNT = 60;

interface Star {
  x: number;
  y: number;
  size: number;
  delay: number;
  duration: number;
  opacity: number;
}

interface ShootingStar {
  id: number;
  startX: number;
  startY: number;
  angle: number;
  length: number;
  duration: number;
}

export function StarField() {
  const stars = useMemo<Star[]>(() =>
    Array.from({ length: STAR_COUNT }, () => ({
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 2 + 0.5,
      delay: Math.random() * 5,
      duration: Math.random() * 3 + 2,
      opacity: Math.random() * 0.6 + 0.2,
    })),
    []
  );

  const [shootingStars, setShootingStars] = useState<ShootingStar[]>([]);

  const spawnShootingStar = useCallback(() => {
    const star: ShootingStar = {
      id: Date.now() + Math.random(),
      startX: Math.random() * 70 + 10,
      startY: Math.random() * 40,
      angle: Math.random() * 30 + 20,
      length: Math.random() * 80 + 60,
      duration: Math.random() * 0.6 + 0.4,
    };
    setShootingStars((prev) => [...prev, star]);
    setTimeout(() => {
      setShootingStars((prev) => prev.filter((s) => s.id !== star.id));
    }, star.duration * 1000 + 500);
  }, []);

  useEffect(() => {
    const schedule = () => {
      const delay = Math.random() * 4000 + 2000;
      return setTimeout(() => {
        spawnShootingStar();
        timerRef = schedule();
      }, delay);
    };
    let timerRef = schedule();
    return () => clearTimeout(timerRef);
  }, [spawnShootingStar]);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {stars.map((star, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full bg-primary/80"
          style={{
            left: `${star.x}%`,
            top: `${star.y}%`,
            width: star.size,
            height: star.size,
          }}
          animate={{ opacity: [star.opacity * 0.3, star.opacity, star.opacity * 0.3] }}
          transition={{ duration: star.duration, repeat: Infinity, delay: star.delay, ease: "easeInOut" }}
        />
      ))}

      <AnimatePresence>
        {shootingStars.map((s) => (
          <motion.div
            key={s.id}
            className="absolute"
            style={{
              left: `${s.startX}%`,
              top: `${s.startY}%`,
              width: s.length,
              height: 1.5,
              transformOrigin: "left center",
              transform: `rotate(${s.angle}deg)`,
              background: `linear-gradient(90deg, transparent, hsl(var(--primary) / 0.8), hsl(var(--accent)))`,
              borderRadius: 2,
            }}
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: [0, 1, 0.8, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: s.duration, ease: "easeOut" }}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

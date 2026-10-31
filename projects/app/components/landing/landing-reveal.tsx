"use client"

import type { ReactNode } from "react"
import { motion, useReducedMotion } from "framer-motion"

/** Progressive enhancement: content stays visible before hydration. */
export function LandingReveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const reduceMotion = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={false}
      whileInView={
        reduceMotion ? undefined : { y: [16, 0], opacity: [0.65, 1] }
      }
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

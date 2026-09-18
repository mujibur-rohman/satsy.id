"use client"

import { useQuery } from "@tanstack/react-query"
import { pdfCapabilitiesQuery, pdfJobsQuery } from "@/lib/query/options"

export const usePdfCapabilities = () => useQuery(pdfCapabilitiesQuery())
export const usePdfJobs = () => useQuery(pdfJobsQuery())

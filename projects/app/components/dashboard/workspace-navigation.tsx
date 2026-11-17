"use client"
import { createContext, useContext } from "react"
export const WorkspaceNavigationContext = createContext({
  openMobile: false,
  setOpenMobile: (opened: boolean) => {
    void opened
  },
})
export const useWorkspaceNavigation = () =>
  useContext(WorkspaceNavigationContext)

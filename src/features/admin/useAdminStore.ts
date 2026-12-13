import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { initialActivity, initialDevices } from './adminData'
import type { Activity, Device } from './adminData'

type AdminState = {
  devices: Device[]
  activity: Activity[]
  setDeviceLock: (deviceId: string, reason: string | null) => void
}

export const useAdminStore = create<AdminState>()(persist(
  (set) => ({
    devices: initialDevices,
    activity: initialActivity,
    setDeviceLock: (deviceId, reason) => set((state) => {
      const device = state.devices.find(({ id }) => id === deviceId)
      const note = reason?.trim()
      const shouldLock = reason !== null

      if (!device || Boolean(device.lock) === shouldLock || (shouldLock && !note)) return state

      const at = Date.now()
      const lock = note ? { reason: note, at } : null
      const entry: Activity = {
        id: (state.activity[0]?.id ?? 0) + 1,
        deviceId,
        action: lock ? 'locked' : 'unlocked',
        reason: lock?.reason ?? device.lock?.reason ?? '',
        at,
      }

      return {
        devices: state.devices.map((item) => item.id === deviceId ? { ...item, lock } : item),
        activity: [entry, ...state.activity],
      }
    }),
  }),
  { name: 'shopweb-admin-demo', partialize: ({ devices, activity }) => ({ devices, activity }) },
))

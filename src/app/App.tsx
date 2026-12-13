import { Navigate, Route, Routes, useLocation } from 'react-router'
import { PublicLayout } from '../layouts/PublicLayout'
import { HomePage } from '../pages/HomePage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { AdminLayout } from '../features/admin/AdminLayout'
import { DevicesPage } from '../features/admin/DevicesPage'
import { AndroidApiPage } from '../features/admin/AndroidApiPage'
import { AnogsPage } from '../features/admin/AnogsPage'
import { AndroidPublisherLoginPage } from '../features/admin/AndroidPublisherAccess'
import { ActivityPage, PackagesPage } from '../features/admin/ResourcesPages'
import { KeyManagementPage } from '../features/admin/KeyManagementPage'
import { useDocumentTheme } from './useDocumentTheme'

function HomeRedirect() {
  const { search, hash } = useLocation()

  return <Navigate to={{ pathname: '/', search, hash }} replace />
}

export function App() {
  useDocumentTheme()

  return (
    <Routes>
      <Route path="/trang-chu" element={<HomeRedirect />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<DevicesPage />} />
        <Route path="goi" element={<PackagesPage />} />
        <Route path="khoa" element={<KeyManagementPage />} />
        <Route path="nhat-ky" element={<ActivityPage />} />
        <Route path="api-android" element={<AndroidApiPage />} />
        <Route path="anogs" element={<AnogsPage />} />
        <Route path="api-android/dang-nhap" element={<AndroidPublisherLoginPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

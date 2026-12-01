import { useEffect } from 'react'
import { AuthProvider, useAuth } from './auth/AuthContext.jsx'
import { ToastProvider } from './components/Toast.jsx'
import Shell from './components/Shell.jsx'
import { useHashRoute } from './utils/router.js'

import LoginScreen from './screens/LoginScreen.jsx'
import DashboardScreen from './screens/DashboardScreen.jsx'
import OrdersScreen from './screens/OrdersScreen.jsx'
import OrderDetailScreen from './screens/OrderDetailScreen.jsx'
import OrderCreateScreen from './screens/OrderCreateScreen.jsx'
import OverdueScreen from './screens/OverdueScreen.jsx'
import InvoicesScreen from './screens/InvoicesScreen.jsx'
import StockCheckScreen from './screens/StockCheckScreen.jsx'
import StockImportScreen from './screens/StockImportScreen.jsx'
import AttendanceScreen from './screens/AttendanceScreen.jsx'
import AttendanceCalendarScreen from './screens/AttendanceCalendarScreen.jsx'
import AttendanceReviewScreen from './screens/AttendanceReviewScreen.jsx'
import PayrollScreen from './screens/PayrollScreen.jsx'
import ChatListScreen from './screens/ChatListScreen.jsx'
import ChatThreadScreen from './screens/ChatThreadScreen.jsx'
import ChatInfoScreen from './screens/ChatInfoScreen.jsx'
import MoreScreen from './screens/MoreScreen.jsx'
import ProfileEditScreen from './screens/ProfileEditScreen.jsx'
import ContentOpsProductionScreen from './screens/ContentOpsProductionScreen.jsx'
import ExpensesScreen from './screens/ExpensesScreen.jsx'
import LeaveRequestScreen from './screens/LeaveRequestScreen.jsx'
import LegalScreen from './screens/LegalScreen.jsx'
import ScanOrderScreen from './screens/ScanOrderScreen.jsx'

function WellmaxApp() {
  const { user, loading } = useAuth()
  const { route, param, params } = useHashRoute()

  useEffect(() => {
    if (!loading && !user && route !== 'login' && route !== 'legal') {
      window.location.hash = '#/login'
    }
    if (!loading && user && route === 'login') {
      window.location.hash = '#/dashboard'
    }
  }, [loading, user, route])

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-appbg">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-2xl font-extrabold text-white">W</div>
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-line border-t-brand-600" />
        </div>
      </div>
    )
  }

  if (!user) {
    if (route === 'legal') return <LegalScreen />
    return <LoginScreen />
  }

  let screen = null
  switch (route) {
    case 'orders':
      screen = <OrdersScreen initialStatus={params.status || ''} />
      break
    case 'order':
      screen = <OrderDetailScreen orderId={param} />
      break
    case 'order-create':
      screen = <OrderCreateScreen />
      break
    case 'order-edit':
      screen = <OrderCreateScreen orderId={param} />
      break
    case 'overdue':
      screen = <OverdueScreen />
      break
    case 'invoices':
      screen = <InvoicesScreen />
      break
    case 'stock-check':
      screen = <StockCheckScreen />
      break
    case 'stock-import':
      screen = <StockImportScreen />
      break
    case 'attendance':
      screen = <AttendanceScreen />
      break
    case 'attendance-calendar':
      screen = <AttendanceCalendarScreen initialMonth={params.month || ''} />
      break
    case 'attendance-review':
      screen = <AttendanceReviewScreen />
      break
    case 'payroll':
      screen = <PayrollScreen initialMonth={params.month || ''} />
      break
    case 'chat':
      screen = <ChatListScreen />
      break
    case 'chat-thread':
      screen = <ChatThreadScreen conversationId={param} kind={params.kind || 'omni'} />
      break
    case 'chat-info':
      screen = <ChatInfoScreen conversationId={param} kind={params.kind || 'omni'} />
      break
    case 'more':
      screen = <MoreScreen />
      break
    case 'profile-edit':
      screen = <ProfileEditScreen />
      break
    case 'content-ops-production':
      screen = <ContentOpsProductionScreen />
      break
    case 'expenses':
      screen = <ExpensesScreen />
      break
    case 'leave-requests':
      screen = <LeaveRequestScreen openId={params.id || ''} />
      break
    case 'legal':
      screen = <LegalScreen />
      break
    case 'scan-order':
      screen = <ScanOrderScreen />
      break
    case 'dashboard':
    default:
      screen = <DashboardScreen />
      break
  }

  return <Shell route={route}>{screen}</Shell>
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <WellmaxApp />
      </ToastProvider>
    </AuthProvider>
  )
}

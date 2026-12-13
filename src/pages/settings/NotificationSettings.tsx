import SettingsPage from '../../components/SettingsPage'
import PushSection from '../../components/PushSection'

export default function NotificationSettings() {
  return (
    <SettingsPage title="Recordatorio diario" subtitle="El aviso para categorizar tus gastos.">
      <PushSection />
    </SettingsPage>
  )
}

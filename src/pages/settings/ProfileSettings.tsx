import SettingsPage from '../../components/SettingsPage'
import ProfileSection from '../../components/ProfileSection'

export default function ProfileSettings() {
  return (
    <SettingsPage title="Mi perfil" subtitle="Tus datos, iguales en todas tus cuentas.">
      <ProfileSection />
    </SettingsPage>
  )
}

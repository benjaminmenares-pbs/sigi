import SettingsPage from '../../components/SettingsPage'
import GmailSection from '../../components/GmailSection'

export default function GmailSettings() {
  return (
    <SettingsPage
      title="Gastos automáticos"
      subtitle="Importa tus compras desde los correos del banco."
    >
      <GmailSection />
    </SettingsPage>
  )
}

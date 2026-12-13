import SettingsPage from '../../components/SettingsPage'

export const APP_VERSION = '1.0'

export default function About() {
  return (
    <SettingsPage title="Acerca de">
      <div className="flex flex-col gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4 text-sm">
        <p className="font-medium">Sigi</p>
        <p className="text-xs text-[var(--tinta-suave)]">Versión {APP_VERSION}</p>
        <p className="text-[var(--tinta-suave)]">
          Gastos, presupuestos e ingresos en pareja. Los gastos del Banco de Chile llegan solos
          desde el correo; el resto se agrega a mano.
        </p>
      </div>
    </SettingsPage>
  )
}

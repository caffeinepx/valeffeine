import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { found, useSettings } from './state'

export default function SettingsComponent() {
	const settings = useSettings()
	return (
		<Page>
			<Design.TableRowGroup title="Appearance">
				<Design.TableSwitchRow
					label="Opaque bar on custom themes"
					subLabel="Strip transparency from the docked bar background so chat messages never bleed through on wallpaper themes."
					value={settings.opaqueBackground}
					onValueChange={(value: boolean) => {
						found.storage?.set({ opaqueBackground: value })
					}}
				/>
			</Design.TableRowGroup>
		</Page>
	)
}

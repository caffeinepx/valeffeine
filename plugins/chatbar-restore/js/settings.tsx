import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { found, useSettings } from './state'

export default function SettingsComponent() {
	const settings = useSettings()
	return (
		<Page>
			<Design.TableRowGroup title="Chat bar style">
				<Design.TableSwitchRow
					label="Classic round buttons"
					subLabel="Split the + and mic/send buttons into separate round circles around the input pill (329.13 look). Turn off to keep Discord's inner pill untouched for maximum compatibility with other chat bar plugins."
					value={settings.classicButtons}
					onValueChange={(value: boolean) => {
						found.storage?.set({ classicButtons: value })
					}}
				/>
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

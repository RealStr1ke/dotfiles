import { App, Variable, Utils, Widget, Hyprland, Notifications, Network, Mpris, Audio, Battery, SystemTray } from '../utils/imports.js';
import settings from '../utils/settings.js';
const { exec, execAsync } = Utils;
const { Box, Button, Label, Revealer, Icon, EventBox, Slider, ProgressBar, CircularProgress } = Widget;

function Launcher() {
	return Box({
		class_name: 'bar-launcher',
		child: Button({
			on_primary_click: () => exec('vicinae toggle'),
			on_secondary_click: () => exec('vicinae toggle'),
			child: Icon({
				icon: `${App.configDir}/assets/images/hyprland-logo.png`,
				size: 16,
			}),
		}),
	});
}

function Workspaces(monitor) {
	const japanese = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
	const arabic = ['١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
	const greek = ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι'];
	const dots = ['●', '●', '●', '●', '●', '●', '●', '●', '●'];
	// const iconSets = [ japanese, arabic, greek, dots ];
	const iconSets = [ arabic, greek, dots ];
	const icons = iconSets[Math.floor(Math.random() * iconSets.length)];
	// const icons = iconSets[2];

	// Buttons are 1-9. Each one is the focused monitor's workspace N (workspaces.ts does the mapping).
	const array = Array.from({ length: 9 }, (_, i) => i + 1);
	return Box({
		class_name: 'bar-workspaces',
		children: array.map(i => {
			return Button({
				on_clicked: () => {
					try {
						console.log(`Switching to workspace ${i}`);
						exec(`bash -c "$HOME/.config/hypr/scripts/tools/workspaces.ts focus ${i}"`);
					} catch (error) {
						console.log(error);
					}
				},
				child: Label({ label: `${icons[array.indexOf(i)]}` }),
				setup: self => self.hook(Hyprland, btn => {
					// Monitor ranges start at 0 or 10 (laptop 1-10, external 11-20), so the base is the focused workspace's decade.
					const focusedId = Hyprland.active.workspace.id;
					const base = focusedId > 0 ? Math.floor((focusedId - 1) / 10) * 10 : 0;
					const id = base + i;
					const active = focusedId == id;
					const occupied = Hyprland.getWorkspace(id)?.windows > 0;
					btn.toggleClassName('bw-focused', active);
					btn.toggleClassName('bw-occupied', active || occupied);
					btn.toggleClassName('bw-unoccupied', !(active || occupied));
				}, 'changed'),
			});
		}),
	});
}

function ClientTitle() {
	const replacementsVar = settings.global;
	return Label({
		class_name: 'bar-title',
		setup: self => {
			const update = () => {
				let window;
				if (Hyprland.active.client.class) window = Hyprland.active.client.class;
				else window = 'Desktop';
				const replacements = replacementsVar.value.classReplacements || {};
				if (replacements[window]) {
					window = replacements[window];
				} else {
					window = window.length > 25 ? window.substring(0, 25) + '...' : window;
				}
				self.label = window;
			};
			// Update on window focus change
			self.hook(Hyprland, update, 'changed');
			// Update in realtime whenever settings.json is saved
			replacementsVar.connect('changed', update);
		},
	});
}

// Disabled: the CPU/RAM widgets are off in bar.js. The top/free polling
// here was the only thing running it, so it's commented out, not deleted.
/*
function SystemInfo() {
	const divide = ([total, free]) => free / total;

	const CPUVar = Variable(0, {
		poll: [
			2000,
			'top -b -n 1',
			out => {
				divide([100, out.split('\n')
					.find(line => line.includes('Cpu(s)'))
					.split(/\s+/)[1]
					.replace(',', '.')]);
			},
		],
	});

	const RAMVar = Variable(0, {
		poll: [
			2000,
			'free',
			out => {
				divide(out.split('\n')
					.find(line => line.includes('Mem:'))
					.split(/\s+/)
					.splice(1, 2));
			},
		],
	});

	console.log(RAMVar);

	const RAM = CircularProgress({
		className: 'bs-ram',
		// thickness: 8,
		setup: self => {
			self.bind('value', RAMVar);
		},
		child: Button({
			onClicked: 'kitty --detach btm',
			className: 'bs-ram-icon',
			child: Label(''),
		}),
	});

	const CPU = CircularProgress({
		className: 'bs-cpu',
		// thickness: 8,
		setup: self => {
			self.bind('value', CPUVar);
		},
		child: Button({
			onClicked: 'kitty --detach btm',
			className: 'bs-cpu-icon',
			child: Label(''),
		}),
	});

	const system = Box({
		className: 'bar-system',
		children: [
			CPU,
			RAM,
		],
	});

	return system;
}

*/

function PowerMenu() {
	return Button({
		on_primary_click: () => exec('bash -c "~/.config/wlogout/launch.sh"'),
		class_name: 'bar-powermenu',
		child: Label({
			label: '',
		}),
	});
}

function Clock(type) {
	if (type === 'revealer') {
		let hover = false;
		let hoverRevealer = false;
		const clockRevealer = EventBox({
			class_name: 'bar-clock-revealer',
			on_hover: () => { hover = true; },
			on_hover_lost: () => { hover = false; },
			child: Box({
				children: [
					Label({
						class_name: 'bcr-clock',
						setup: self => self.poll(1000, label => {
							execAsync(['date', '+%I:%M:%S %p'])
								.then(date => label.label = date).catch(console.error);
						}),
					}),
					Revealer({
						transition: 'slide_left',
						transition_duration: 350,
						child: EventBox({
							on_hover: () => { hoverRevealer = true; },
							on_hover_lost: () => { hoverRevealer = false; },
							child: Label({
								class_name: 'bcr-date',
								setup: self => self.poll(60000, label => {
									execAsync(['date', '+%A, %B %d, %Y (%V)'])
										.then(date => label.label = date).catch(console.error);
								}),
							}),
						}),
						setup: self => self.poll(100, revealer => {
							revealer.reveal_child = hover || hoverRevealer;
						}),
					}),
				],
			}),
		});
		return clockRevealer;
	} else if (type === 'button') {
		let shortLong = true;
		const clock = Button({
			on_primary_click: () => { shortLong = !shortLong; },
			class_name: 'bar-clock-button',
			child: Label({
				class_name: 'bcb-label',
				setup: self => self.poll(1000, label => {
					const format = shortLong
						? '+%I:%M:%S %p | %A, %B %d, %Y (%V)'
						: '+%I:%M:%S %p | %a, %b %d, %Y';
					execAsync(['date', format])
						.then(date => label.label = date).catch(console.error);
				}),
			}),
		});
		return clock;
	}
}

function NetworkInfo() {
	let hover = false;
	let hoverRevealer = false;
	const network = EventBox({
		class_name: 'bar-network',
		on_hover: () => { hover = true; },
		on_hover_lost: () => { hover = false; },
		child: Box({
			children: [
				Label({
					class_name: 'bn-icon',
					setup: self => self.hook(Network, label => {
						let icon = '';
						if (Network.connectivity == 'unknown' || Network.connectivity == 'none') {
							icon = '󰤭';
						} else if (Network.wifi) {
							if (Network.wifi.internet === 'connected') {
								const wifiStrength = Network.wifi.strength; // 0 - 100
								if (wifiStrength >= 100) {
									icon = '󰤩';
								} else if (wifiStrength > 75) {
									icon = '󰤥';
								} else if (wifiStrength > 50) {
									icon = '󰤢';
								} else if (wifiStrength > 25) {
									icon = '󰤟';
								} else {
									icon = '󰤯';
								}
							} else if (Network.wifi.internet === 'connecting') {
								icon = '';
							} else if (Network.wifi.internet === 'disconnected') {
								icon = '󰤭';
							}
						} else if (Network.wired) {
							icon = '󰈀';
						}
						label.label = icon;
					}, 'changed'),
				}),
				Revealer({
					transition: 'slide_left',
					transition_duration: 350,
					child: EventBox({
						on_hover: () => { hoverRevealer = true; },
						on_hover_lost: () => { hoverRevealer = false; },
						child: Label({
							class_name: 'bn-text',
							setup: self => self.hook(Network, label => {
								let text = '';
								if (Network.connectivity === 'unknown') {
									text = 'Unknown';
								} else if (Network.connectivity === 'none') {
									text = 'Not Connected';
								} else if (Network.wifi) {
									if (Network.wifi.internet === 'disconnected') {
										text = 'Disconnected';
									} else if (Network.wifi.internet === 'connecting') {
										text = 'Connecting';
									} else if (Network.wifi.internet === 'connected') {
										text = Network.wifi.ssid;
									}
								} else if (Network.wired) {
									text = 'Wired';
								}
								label.label = text;
							}, 'changed'),
						}),
					}),
					setup: self => self.poll(100, revealer => {
						revealer.reveal_child = hover || hoverRevealer;
					}),
				}),
			],
		}),
	});
	return network;
}

function VolumeInfo() {
	let hover = false;
	let hoverRevealer = false;
	const volume = EventBox({
		class_name: 'bar-volume',
		on_hover: () => { hover = true; },
		on_hover_lost: () => { hover = false; },
		child: Box({
			children: [
				Label({
					class_name: 'bv-icon',
					setup: self => self.hook(Audio, label => {
						if (!Audio.speaker) {
							label.label = '󰖁';
						} else if (Audio.speaker.is_muted) {
							label.label = '';
						} else if (Audio.speaker.volume * 100 > 50) {
							label.label = '󰕾';
						} else if (Audio.speaker.volume * 100 > 0) {
							label.label = '󰖀';
						} else {
							label.label = '';
						}
					}, 'speaker-changed'),
				}),
				Revealer({
					transition: 'slide_right',
					transition_duration: 350,
					child: EventBox({
						on_hover: () => { hoverRevealer = true; },
						on_hover_lost: () => { hoverRevealer = false; },
						child: Box({
							class_name: 'bv-slider',
							css: 'min-width: 140px',
							child: Slider({
								hexpand: true,
								draw_value: false,
								on_change: ({ value }) => {
									if (Audio.speaker) Audio.speaker.volume = value;
								},
								setup: self => self.hook(Audio, slider => {
									if (!Audio.speaker) {return;}
									slider.value = Audio.speaker.volume;
								}, 'speaker-changed'),
							}),
						}),
					}),
					setup: self => self.poll(100, revealer => {
						revealer.reveal_child = hover || hoverRevealer;
					}),
				}),
			],
		}),
	});
	return volume;
}

function BatteryInfo() {
	let hover = false;
	let hoverRevealer = false;
	const battery = EventBox({
		class_name: 'bar-battery',
		on_hover: () => { hover = true; },
		on_hover_lost: () => { hover = false; },
		child: Box({
			children: [
				Label({
					class_name: 'bb-icon',
					setup: self => self.hook(Battery, label => {
						const icons = ['󰂎', '󰁺', '󰁻', '󰁼', '󰁽', '󰁾', '󰁿', '󰂀', '󰂁', '󰂂', '󰁹'];
						if (Battery.charging) {
							label.label = '󰂄';
						} else if (Battery.percent < 0) {
							label.label = '';
						} else {
							// Clamp so 100% (index 10) is the last icon, never out of range.
							const index = Math.min(Math.floor(Battery.percent / 10), icons.length - 1);
							label.label = icons[index];
						}
					}, 'changed'),
				}),
				Revealer({
					transition: 'slide_right',
					transition_duration: 350,
					child: EventBox({
						on_hover: () => { hoverRevealer = true; },
						on_hover_lost: () => { hoverRevealer = false; },
						child: Box({
							css: 'min-width: 140px',
							child: ProgressBar({
								class_name: 'bb-progress',
								vpack: 'center',
								setup: self => self.hook(Battery, progress => {
									if (Battery.percent < 0) {return;}
									progress.fraction = Battery.percent / 100;
								}, 'changed'),
							}),
						}),
					}),
					setup: self => self.poll(100, revealer => {
						revealer.reveal_child = hover || hoverRevealer;
					}),
				}),
			],
		}),
	});
	return battery;
}

function Notification() {
	return Button({
		class_name: 'bar-notification',
		child: Box({
			children: [
				Revealer({
					transition: 'slide_right',
					transition_duration: 350,
					child: Label({
						class_name: 'bnf-label',
						setup: self => self.hook(Notifications, label => {
							label.label = Notifications.popups[Notifications.popups.length - 1]?.summary || '';
						}, 'changed'),
					}),
					setup: self => self.hook(Notifications, revealer => {
						revealer.reveal_child = Notifications.popups.length > 0;
					}, 'changed'),
				}),
				Icon({
					class_name: 'bnf-icon',
					size: 18,
					setup: self => self.hook(Notifications, icon => {
						if (Notifications.popups.length > 0) {
							icon.icon = `${App.configDir}/assets/images/notif-alert.svg`;
						} else {
							icon.icon = `${App.configDir}/assets/images/notif-regular.svg`;
						}
					}, 'changed'),
				}),
			],
			setup: self => self.hook(Notifications, box => {
				const last = Notifications.popups[Notifications.popups.length - 1];
				box.toggleClassName('bnf-notif-critical', last?.urgency === 'critical');
			}, 'changed'),
		}),
	});
}

function Gap() {
	return Box({
		hexpand: true,
		width_request: 14,
	});
}

function Separator(sep) {
	return Box({
		class_name: 'bar-separator',
		valign: 'center',
		child: Label({
			label: sep || '●',
		}),
	});
}

function Media() {
	let hover = false;
	return Button({
		class_name: 'bar-media',
		on_primary_click: () => Mpris.getPlayer('')?.playPause(),
		on_scroll_up: () => Mpris.getPlayer('')?.next(),
		on_scroll_down: () => Mpris.getPlayer('')?.previous(),
		on_hover: () => { hover = true; },
		on_hover_lost: () => { hover = false; },
		child: Box({
			children: [
				Icon({
					class_name: 'bm-icon',
					icon: `${App.configDir}/assets/images/music.svg`,
				}),
				Revealer({
					transition: 'slide_left',
					transition_duration: 350,
					child: Label({
						class_name: 'bm-title',
						setup: self => self.hook(Mpris, label => {
							const mpris = Mpris.getPlayer('');
							let text = '';
							if (mpris) {
								if (mpris.trackArtists[0] === 'Unknown artist' || mpris.trackArtists[0] === '') {
									text = `${mpris.trackTitle}`;
								} else if (mpris.trackTitle !== '') {
									text = `${mpris.trackArtists.join(', ')} - ${mpris.trackTitle}`;
								}
							}
							label.label = text.length > 30 ? text.substring(0, 30) + '...' : text;
						}, 'changed'),
					}),
					setup: self => self.poll(100, revealer => {
						revealer.reveal_child = hover;
					}),
				}),
			],
		}),
	});
}

function SysTray() {
	return Box({
		class_name: 'bar-systray',
		setup: self => self.hook(SystemTray, box => {
			box.children = SystemTray.items.map(item => Button({
				child: Icon(),
				on_primary_click: (_, event) => item.activate(event),
				on_secondary_click: (_, event) => item.openMenu(event),
				setup: button => button.hook(item, () => {
					button.child.icon = item.icon;
					button.tooltip_markup = item.tooltip_markup;
				}, 'changed'),
			}));
		}, 'changed'),
	});
}

// Export all the functions
export default {
	Launcher,
	Workspaces,
	ClientTitle,
	Clock,
	VolumeInfo,
	BatteryInfo,
	NetworkInfo,
	PowerMenu,
	Notification,
	Gap,
	Separator,
	Media,
	SysTray,
};

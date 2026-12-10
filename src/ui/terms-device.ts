// The Device / Keyboard screen's words, in both voices (ADR 0006, 0040):
// identity, build, firmware update, capabilities, battery, connection,
// Bluetooth profiles, split link latency, matrix tester, diagnostics and
// danger zone. Part of the one table in ./terms.ts, kept apart so each file
// stays short.

import type { Term } from "./terms";

export const DEVICE_TERMS = {
  // Bluetooth radio & host slots: RMK calls them BLE and profiles (not tap-timing profiles).
  "ble.name": { technical: "BLE", friendly: "Bluetooth" },
  "ble.profiles": { technical: "BLE profiles", friendly: "Bluetooth profiles" },
  "ble.profile": { technical: "Profile", friendly: "Bluetooth profile" },
  "ble.active": { technical: "selected", friendly: "in use" },
  "ble.switch": { technical: "Switch", friendly: "Type here" },
  "ble.switchTitle": {
    technical: "Make profile {slot} the active BLE connection",
    friendly: "Type to the computer paired on profile {slot}",
  },
  "ble.forget": { technical: "Clear bond", friendly: "Forget computer" },
  "ble.forgetTitle": {
    technical: "Clear the bond stored in profile {slot}",
    friendly: "Forget the computer paired on profile {slot}",
  },
  "ble.forgetAll": { technical: "Clear all", friendly: "Forget all" },
  "ble.forgetAllTitle": {
    technical: "Clear every host bond (split-half and dongle bonds stay)",
    friendly: "Forget every paired computer",
  },
  "ble.confirmForgetAll": { technical: "Confirm clear all", friendly: "Forget every computer" },
  "ble.peripherals": { technical: "Peripherals", friendly: "Other halves" },
  "ble.peripheral": { technical: "Peripheral {n}", friendly: "Half {n}" },

  // Identity, build & connection cards (ui/device/DeviceMode.tsx, BuildCard.tsx)
  "device.identity": { technical: "Identity", friendly: "About this keyboard" },
  "device.product": { technical: "Product", friendly: "Product" },
  "device.manufacturer": { technical: "Manufacturer", friendly: "Manufacturer" },
  "device.serial": { technical: "Serial", friendly: "Serial" },
  "device.vidPid": { technical: "Vendor / product id", friendly: "Hardware ID" },
  "device.rmkFirmware": { technical: "RMK firmware", friendly: "Firmware version" },
  "device.rynkProtocol": { technical: "Rynk protocol", friendly: "Connection protocol" },
  "device.build": { technical: "Build", friendly: "Software version" },
  "device.firmware": { technical: "Firmware", friendly: "Firmware" },
  "device.clientRev": { technical: "This client · {input}", friendly: "App · {input}" },
  "device.battery": { technical: "Battery", friendly: "Battery" },
  "device.connection": { technical: "Connection", friendly: "Connection" },
  "device.session": { technical: "Session", friendly: "Connected device" },
  "device.transport": { technical: "Transport", friendly: "Connected over" },

  // Capabilities & transport policy (ui/device/DeviceMode.tsx, AutoSwitchToggle.tsx). {count} is a number.
  "device.capabilities": { technical: "Capabilities", friendly: "What it can do" },
  "device.matrix": { technical: "Matrix", friendly: "Key grid" },
  "device.encoders": { technical: "Encoders", friendly: "Knobs" },
  "device.macroSpace": { technical: "Macro space", friendly: "Room for macros" },
  "device.leds": { technical: "LEDs", friendly: "Key lights" },
  "device.storage": { technical: "persistent storage", friendly: "keeps changes" },
  "device.lighting": { technical: "RGB lighting", friendly: "RGB lights" },
  "device.split": { technical: "split · {count}p", friendly: "{halves} halves" },
  "device.bluetooth": { technical: "BLE · {count} profiles", friendly: "Bluetooth · {count} profiles" },
  "device.bulk": { technical: "bulk transfer", friendly: "fast transfer" },
  "device.centralHalf": { technical: "central half", friendly: "main half" },
  "device.preferred": { technical: "Preferred output", friendly: "Typing goes to" },
  "device.followCable": { technical: "Auto-switch transport", friendly: "Follow the cable" },
  "device.followCableHint": {
    technical: "Plugging USB in prefers USB; unplugging prefers BLE again. Output keys still override it until the cable next moves.",
    friendly: "Plugging USB in switches typing to USB and unplugging hands it back to Bluetooth. Output keys still override it until the cable next moves.",
  },

  // Firmware update card (ui/device/FirmwareUpdateCard.tsx)
  "device.firmwareUpdate": { technical: "Firmware update", friendly: "Firmware update" },
  "device.channel": { technical: "Channel", friendly: "Release channel" },
  "device.installed": { technical: "Installed", friendly: "Installed" },
  "device.latest": { technical: "Latest", friendly: "Latest" },
  "device.installFirmware": { technical: "Install latest firmware…", friendly: "Install update…" },
  "device.reinstallFirmware": { technical: "Reinstall latest firmware…", friendly: "Reinstall firmware…" },

  // Split link latency card (ui/device/SplitLatencyCard.tsx)
  "device.splitLatency": { technical: "Split link latency", friendly: "Split link speed" },
  "device.splitLatencyHint": {
    technical: "Maximum BLE connection events the central may skip while active. The runtime override is volatile; leave it blank to follow the current power source.",
    friendly: "How many wireless checks the main half may skip to save battery. The temporary override resets on restart; leave it blank to follow power.",
  },
  "device.latencyPowered": { technical: "USB-powered default", friendly: "When plugged in" },
  "device.latencyBattery": { technical: "Battery default", friendly: "On battery" },
  "device.latencyOverride": { technical: "Runtime override", friendly: "Temporary override" },
  "device.applyPolicy": { technical: "Apply policy", friendly: "Apply" },
  "device.restoreAuto": { technical: "Restore automatic", friendly: "Follow power automatically" },

  // Matrix tester card (ui/device/MatrixTester.tsx)
  "device.matrixTester": { technical: "Matrix tester", friendly: "Key tester" },
  "device.testMatrix": { technical: "Test matrix", friendly: "Test keys" },
  "device.stopTest": { technical: "Stop test", friendly: "Stop test" },
  "device.matrixTesterHint": {
    technical: "Poll the live key matrix and light up whatever is physically pressed — handy for checking switches and solder joints.",
    friendly: "Press keys on your keyboard to see them light up here — handy for checking switches.",
  },

  // Diagnostics card (ui/device/DiagnosticsCard.tsx)
  "device.diagnostics": { technical: "Session diagnostics", friendly: "Connection log" },
  "device.copyTrace": { technical: "Copy full trace", friendly: "Copy log" },
  "device.lightingReport": { technical: "Lighting report", friendly: "Lighting summary" },
  "device.lightingReportHint": {
    technical: "One line for the firmware team: the board, the firmware as it reports itself, its effects, and the scene cells it holds and uses.",
    friendly: "One line to share for troubleshooting: the keyboard, its firmware, its effects, and how many key lights it holds and uses.",
  },
  "device.copyLightingReport": { technical: "Copy lighting report", friendly: "Copy lighting summary" },

  // Danger zone card (ui/device/DangerZone.tsx)
  "device.dangerZone": { technical: "Danger zone", friendly: "Reset & flashing" },
  "device.bootloaderTitle": { technical: "Reboot into the bootloader?", friendly: "Enter flashing mode?" },
  "device.bootloaderBody": {
    technical: "The keyboard disconnects and stops typing until it is flashed or switched off and on.",
    friendly: "The keyboard disconnects and stops typing until new firmware is flashed or you turn it off and back on.",
  },
  "device.bootloaderConfirm": { technical: "Reboot to bootloader", friendly: "Enter flashing mode" },
  "device.bootloaderDesc": {
    technical: "Reboot the keyboard into its bootloader for firmware flashing. The device will disconnect and stop typing until it is flashed or power-cycled.",
    friendly: "Restart the keyboard in flashing mode to install firmware. It disconnects and stops typing until flashed or turned off and on.",
  },
  "device.bootloaderAction": { technical: "Reboot to bootloader…", friendly: "Enter flashing mode…" },
  "device.wipeTitle": { technical: "Wipe everything stored on the keyboard?", friendly: "Reset keyboard to factory defaults?" },
  "device.wipeBody": {
    technical: "Its keymap, layer names, combos, morse, macros, lighting scenes and Bluetooth pairings are erased. It restarts on stock defaults; pair your computers and phones again afterwards.",
    friendly: "Your layout, layer names, combos, tap patterns, macros, key lights and Bluetooth pairings are erased. It restarts on stock defaults; pair your computers and phones again afterwards.",
  },
  "device.wipeConfirm": { technical: "Wipe keyboard", friendly: "Reset keyboard" },
  "device.wipeDesc": {
    technical: "Wipe everything persisted on the keyboard, including its keymap, layer names, combos, morses, macros, lighting scenes, and Bluetooth pairings. The keyboard reboots on stock defaults and disconnects; paired computers and phones must be paired again. This action is not available in an offline workspace.",
    friendly: "Erase everything saved on the keyboard, including your layout, layer names, combos, tap patterns, macros, key lights, and Bluetooth pairings. It restarts on stock defaults and disconnects; paired computers and phones must be paired again. Not available for layout files.",
  },
  "device.wipeAction": { technical: "Wipe stored settings…", friendly: "Reset keyboard to defaults…" },
} as const satisfies Record<string, Term>;

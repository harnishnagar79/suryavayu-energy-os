# SuryaVayu Solar Monitor — ESP32 + INA219

This folder has the free hardware sketch for the SuryaVayu IoT solar monitor.
It uses an ESP32 DevKit V1 and an INA219 sensor to measure a small solar panel.
It sends one reading every 10 seconds to your SuryaVayu server.

**Low-voltage DC only.** Use a small 6 V 1 W solar panel and a small low-voltage DC load (for example a small DC motor, LED or resistor). Never connect household AC mains, a wall socket, an inverter or a high-voltage solar panel to this circuit.

## What you need

- ESP32 DevKit V1 board
- INA219 current and voltage sensor breakout (I2C)
- Small 6 V 1 W solar panel
- Small low-voltage DC load
- Breadboard and jumper wires
- USB cable and a laptop with the free Arduino IDE

## Wiring (simple words)

1. **Panel positive (+)** wire goes to **INA219 VIN+**.
2. **INA219 VIN−** goes to the **load positive (+)**.
3. **Panel negative (−)** and **load negative (−)** both go to **ESP32 GND** (common ground).
4. **INA219 VCC** goes to **ESP32 3V3**.
5. **INA219 GND** goes to **ESP32 GND**.
6. **INA219 SDA** goes to **GPIO21** on the ESP32.
7. **INA219 SCL** goes to **GPIO22** on the ESP32.

Check the labels on your INA219 board. Some boards print VCC, GND, SDA, SCL in a different order. Keep the panel in moderate light or shade first. Check all wires before powering the ESP32 by USB. Do not exceed the INA219 board limits (usually 26 V and a few amps; this project only uses a 6 V panel).

## Setup steps on your laptop

1. Install the free **Arduino IDE**.
2. Add the **ESP32 board package** (Espressif) in Arduino IDE Boards Manager.
3. Install the free **Adafruit INA219** library from Library Manager.
4. Open your SuryaVayu website. Use the live HTTPS link, for example `https://YOUR-SERVICE.onrender.com`, or start the app on your laptop for a local test.
5. Log in as the boss. Open **IoT Solar Monitor** from the admin page.
6. Register a device. Use a Device ID like `SV_SOLAR_001`. Copy the token that the page shows **once**.
7. Open `esp32_ina219_solar/esp32_ina219_solar.ino` in Arduino IDE.
8. Fill the four values at the top:
   - `WIFI_SSID` = your Wi-Fi name
   - `WIFI_PASSWORD` = your Wi-Fi password
   - `API_URL` = `https://YOUR-SERVICE.onrender.com/api/iot/readings` for the live site. For a laptop-only test use `http://YOUR_LAPTOP_IP:3000/api/iot/readings` (the laptop IP on the same Wi-Fi, for example `http://192.168.1.20:3000/api/iot/readings`).
   - `DEVICE_TOKEN` = the token you copied from the page
9. Select board **DOIT ESP32 DEVKIT V1** and the correct USB port. Click **Upload**.
10. Open **Serial Monitor** at 115200 baud to see connection messages.

Do **not** save real Wi-Fi passwords or tokens in a file that you share or put in a git repository. Keep them only on your own laptop.

## What you should see

- The dashboard shows **Connected** only when fresh real readings arrive from the ESP32. The browser page itself never creates fake readings or marks a device connected without a recent reading.
- Values shown: voltage in V, current in mA, power in W, total energy in Wh and kWh, and last data time.
- If you unplug the ESP32 or stop the sketch, the last reading stays visible and the device changes to **Disconnected** after the timeout (default 60 seconds). Old readings are never shown as live.
- If the Wi-Fi drops, the ESP32 keeps up to 12 readings in memory and retries them when the network returns.
- A device set to simulation mode is marked **Demo mode** and its values are not stored as real readings.

## Energy maths

- Power in mW = voltage (V) × current (mA).
- The server integrates energy in Wh between successive readings with the trapezoid rule: average power (W) × time (hours).
- Duplicate timestamps and timestamps older than the latest reading are rejected, so the same interval is never counted twice.
- Long gaps are not counted, because the power during the gap is unknown.

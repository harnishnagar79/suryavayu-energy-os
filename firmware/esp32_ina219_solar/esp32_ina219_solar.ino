/*
  SuryaVayu IoT Solar Monitor — ESP32 DevKit V1 + INA219
  LOW-VOLTAGE DC EXPERIMENT ONLY: small 6 V 1 W solar panel and a small DC load.
  Never connect household mains AC or a high-voltage panel to this circuit.

  What it does:
   - Reads bus voltage (V), current (mA) and power from the INA219 sensor.
   - Uses power (mW) = voltage (V) x current (mA).
   - Integrates energy (Wh) over time between readings.
   - Sends JSON to POST /api/iot/readings every 10 seconds with the device token.
   - Keeps unsent readings in a small queue and retries when Wi-Fi or the server is offline.
   - Uses free NTP time so each reading has a real UTC timestamp.
   - The web dashboard shows Connected only after fresh real readings from this device.
     An old reading becomes Disconnected; simulation mode never counts as a real device.

  Libraries (Arduino Library Manager, both free):
   - "Adafruit INA219" by Adafruit
   - ESP32 board package by Espressif

  Do NOT put real Wi-Fi passwords or device tokens in this file before sharing or committing.
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <Adafruit_INA219.h>
#include <time.h>

// ====================== FILL THESE ON YOUR LAPTOP ======================
const char* WIFI_SSID     = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* API_URL       = "https://YOUR-SERVICE.onrender.com/api/iot/readings";  // replace YOUR-SERVICE with your Render service name; laptop test: http://YOUR_LAPTOP_IP:3000/api/iot/readings
const char* DEVICE_ID     = "SV_SOLAR_001";
const char* DEVICE_TOKEN  = "PASTE_DEVICE_TOKEN_FROM_IOT_PAGE";
// =======================================================================

const unsigned long SEND_INTERVAL_MS = 10000UL;  // one reading every 10 seconds
const int MAX_QUEUE = 12;                        // about two minutes of retry data
const float MAX_ENERGY_GAP_SECONDS = 60.0;       // do not count energy over long gaps

Adafruit_INA219 ina219;
String queuePayloads[MAX_QUEUE];
int queueCount = 0;

unsigned long lastReadingMs = 0;
float previousPowerMw = 0.0;
unsigned long previousReadingMs = 0;
bool havePrevious = false;
float energyWhTotal = 0.0;

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.print("Connecting to Wi-Fi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 15000UL) {
    delay(500);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(" connected, IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println(" not connected yet. Will retry.");
  }
}

bool timeIsReady() {
  time_t now = time(nullptr);
  return now > 1700000000;  // after November 2023 means NTP sync worked
}

String utcIsoTimestamp() {
  time_t now = time(nullptr);
  struct tm tmUtc;
  gmtime_r(&now, &tmUtc);
  char buffer[24];
  strftime(buffer, sizeof(buffer), "%Y-%m-%dT%H:%M:%SZ", &tmUtc);
  return String(buffer);
}

void queueAdd(const String& payload) {
  if (queueCount >= MAX_QUEUE) {
    // Drop the oldest unsent reading so the latest data still gets through.
    for (int i = 1; i < queueCount; i++) queuePayloads[i - 1] = queuePayloads[i];
    queueCount--;
    Serial.println("Queue full: dropped oldest unsent reading.");
  }
  queuePayloads[queueCount++] = payload;
}

// Sends queued payloads oldest first. Stops at the first network failure and retries later.
void sendQueue() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
    if (WiFi.status() != WL_CONNECTED) return;
  }
  while (queueCount > 0) {
    HTTPClient http;
    http.setTimeout(5000);
    if (!http.begin(API_URL)) {
      Serial.println("HTTP begin failed. Will retry.");
      return;
    }
    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-Device-Key", DEVICE_TOKEN);
    int code = http.POST(queuePayloads[0]);
    http.end();

    if (code == 200) {
      Serial.println("Reading sent: " + queuePayloads[0]);
    } else if (code == 409) {
      // Duplicate or older timestamp: the server already handled it. Do not resend.
      Serial.print("Server skipped reading (HTTP 409): ");
      Serial.println(code);
    } else {
      Serial.print("Send failed (HTTP ");
      Serial.print(code);
      Serial.println("). Kept in queue for retry.");
      return;
    }
    for (int i = 1; i < queueCount; i++) queuePayloads[i - 1] = queuePayloads[i];
    queueCount--;
  }
}

void takeReading() {
  if (!timeIsReady()) {
    Serial.println("Network time not ready. Reading skipped, will retry.");
    return;
  }

  float voltage = ina219.getBusVoltage_V();
  float currentMa = ina219.getCurrent_mA();
  if (voltage < 0) voltage = 0;
  if (currentMa < 0) currentMa = 0;  // tiny negative values are sensor noise
  float powerMw = voltage * currentMa;  // mW = V x mA

  unsigned long nowMs = millis();
  if (havePrevious && previousReadingMs > 0) {
    float dtSeconds = (nowMs - previousReadingMs) / 1000.0;
    if (dtSeconds > 0 && dtSeconds <= MAX_ENERGY_GAP_SECONDS) {
      float averagePowerW = ((previousPowerMw + powerMw) / 2.0) / 1000.0;
      energyWhTotal += averagePowerW * (dtSeconds / 3600.0);
    }
  }
  previousPowerMw = powerMw;
  previousReadingMs = nowMs;
  havePrevious = true;

  // Build JSON manually to avoid large library dependencies.
  String json = "{";
  json += "\"device_id\":\"" + String(DEVICE_ID) + "\",";
  json += "\"voltage\":" + String(voltage, 3) + ",";
  json += "\"current\":" + String(currentMa, 3) + ",";
  json += "\"power\":" + String(powerMw, 3) + ",";
  json += "\"energy_wh\":" + String(energyWhTotal, 6) + ",";
  json += "\"timestamp\":\"" + utcIsoTimestamp() + "\"";
  json += "}";

  queueAdd(json);
  sendQueue();
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println();
  Serial.println("SuryaVayu IoT Solar Monitor starting...");

  Wire.begin();  // ESP32 default I2C pins: SDA = GPIO21, SCL = GPIO22
  if (!ina219.begin()) {
    Serial.println("INA219 not found. Check wiring: VCC to 3V3, GND to GND, SDA to GPIO21, SCL to GPIO22.");
    while (true) delay(1000);
  }
  Serial.println("INA219 ready.");

  connectWiFi();
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  unsigned long start = millis();
  while (!timeIsReady() && millis() - start < 10000UL) delay(500);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWiFi();

  unsigned long nowMs = millis();
  if (nowMs - lastReadingMs >= SEND_INTERVAL_MS) {
    lastReadingMs = nowMs;
    takeReading();
  }
  // Keep retrying any queued reading when the connection comes back.
  if (queueCount > 0) sendQueue();

  delay(250);
}

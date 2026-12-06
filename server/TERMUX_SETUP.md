# DoorbellDost Termux + Cloudflare Free Tunnel Guide (₹0 / No Card)

## Security Check: Kya Cloudflare Tunnel se Android Hack Ho Sakta Hai?
- **Nahi.** `cloudflared tunnel --url http://127.0.0.1:4546` sirf aapke Node.js API port (`127.0.0.1:4546`) ko expose karta hai.
- Aapka **Android storage, photos, WhatsApp, SMS, camera, ya Termux shell** bilkul expose **nahi** hota. Termux Android ke sandbox me bina root ke chalta hai.
- `start-termux.sh` server ko `HOST=127.0.0.1` par bind karta hai (local Wi-Fi par bhi open nahi rehta), aur `server/index.js` me **rate limiting** (global + auth) aur **security headers** (`nosniff`, `X-Frame-Options: DENY`) active hain.
- **Zero router port-forwarding**, aur aapke ghar/SIM ka real IP address bhi Cloudflare hide rakhta hai.

---

## Step 1: Extra Android Phone me Termux Setup
Play Store ke purane Termux ki jagah **F-Droid / GitHub** se latest Termux install karein, phir Termux kholkar run karein:

```bash
pkg update && pkg upgrade -y
pkg install nodejs cloudflared termux-api -y
node -v
```
*(Ensure `node -v` **v22.5+** ya **v24+** dikhaye.)*

## Step 2: `server/` Folder Phone me Copy Karein
PC se `DoorbellDost/server` folder phone ke `Downloads/doorbelldost-server` me copy karein, phir Termux me:

```bash
termux-setup-storage
mkdir -p ~/doorbelldost-server
cp -r ~/storage/downloads/doorbelldost-server/* ~/doorbelldost-server/
cd ~/doorbelldost-server
sed -i 's/\r$//' start-termux.sh
chmod +x start-termux.sh
```

## Step 3: Server + Cloudflare Free Tunnel Start Karein
```bash
bash start-termux.sh
```
Terminal me ek public HTTPS URL dikhega, jaise:
`https://random-words-here.trycloudflare.com`

> **Tip (Permanent Free URL ke liye):** Quick tunnel (`trycloudflare.com`) restart karne par URL badal jaata hai. Agar aapko permanent URL chahiye to free Cloudflare account me apna domain add karke Cloudflare Zero Trust -> Tunnels se token lekar run karein:
> `CF_TUNNEL_TOKEN="your_token_here" bash start-termux.sh`

## Step 4: Android Battery Optimization Off Karein
Phone Settings -> Apps -> **Termux** -> Battery -> **Unrestricted** set karein aur phone ko charger + Wi-Fi par rakhein.

## Step 5: App (`apiConfig.ts`) me Tunnel URL Set Karke APK Build Karein
Apne PC par `DoorbellDost/src/config/apiConfig.ts` me `LAN_API_URL` update karein:
```ts
const LAN_API_URL = 'https://your-tunnel-url.trycloudflare.com';
```
*(Aur agar OTP + Maps bhi isi Termux server par chalane hain to `AUTH_API_BASE_URL = API_BASE_URL` aur `MAPS_API_BASE_URL = API_BASE_URL` kar dein.)*
Phir APK build kar dein!

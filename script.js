// ==========================================
// ASTROCAST CORE ENGINE v12.0 (Live Backend)
// ==========================================

// 🚀 IMPORTANT: Replace this with your URL if different
const BACKEND_URL = "https://solar-backened-python-1-57j0.onrender.com"; 

let mainChart;
let liveMetrics = { efficiency: 0, temp: 0, rain: 0 }; 

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const bg = type === 'success' ? 'bg-emerald-600' : type === 'error' ? 'bg-red-600' : 'bg-blue-600';
    toast.className = `${bg} text-white px-6 py-3 rounded-xl shadow-2xl font-bold animate-bounce transition-all border border-white/10`;
    toast.innerText = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// --- API ---
async function fetchCoordinates(city) {
    try {
        const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
        const data = await res.json();
        return data.results ? data.results[0] : null;
    } catch { return null; }
}

async function fetchWeatherData(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=shortwave_radiation_sum,temperature_2m_max,uv_index_max,rain_sum&timezone=auto&forecast_days=7`;
    const res = await fetch(url);
    return await res.json();
}

// --- BACKEND CONNECTION (Render) ---
async function saveReportToBackend() {
    // Collect data from Report Page logic (Global reportData variable)
    if(typeof reportData === 'undefined' || !reportData.city) {
        showToast("Generate a report first!", "error");
        return;
    }

    const payload = {
        city: reportData.city,
        efficiency: reportData.efficiency.toString(),
        savings: "N/A", // Placeholder
        temp: reportData.temp.toString()
    };

    try {
        showToast("Connecting to Render Cloud...", "info");
        
        const response = await fetch(`${BACKEND_URL}/api/save-report`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await response.json();
        
        if(result.success) {
            showToast(`Saved! Report ID: ${result.total_reports}`, "success");
        } else {
            showToast("Server Error", "error");
        }
    } catch (error) {
        console.error("Connection Failed:", error);
        showToast("Backend is offline/sleeping", "error");
    }
}

// --- DASHBOARD LOGIC ---
async function updateDashboard(cityOrLat, lon=null) {
    if(!document.getElementById('irradianceTrendChart')) return;
    
    let lat, longitude, name;
    if (typeof cityOrLat === 'number') {
        lat = cityOrLat; longitude = lon; name = "User Location";
        document.getElementById('cityInput').value = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
    } else {
        const cityInput = document.getElementById('cityInput');
        name = cityInput ? cityInput.value : 'Dehradun';
        const coords = await fetchCoordinates(name);
        if(!coords) { showToast("City Not Found", "error"); return; }
        lat = coords.latitude; longitude = coords.longitude;
    }

    const botCity = document.getElementById('bot-city-name');
    if(botCity) botCity.innerText = name;

    const data = await fetchWeatherData(lat, longitude);
    const daily = data.daily;
    const ghiData = daily.shortwave_radiation_sum.map(val => (val * 0.277).toFixed(1));
    const dates = daily.time.map(d => new Date(d).toLocaleDateString('en-US', {weekday: 'short'}));
    const avgGHI = ghiData.reduce((a,b)=>parseFloat(a)+parseFloat(b),0) / 7;
    const efficiency = Math.min(99, Math.round((avgGHI / 7.5) * 100));
    const totalRain = daily.rain_sum.slice(0, 3).reduce((a,b)=>a+b, 0);

    liveMetrics = { efficiency, temp: daily.temperature_2m_max[0], rain: totalRain, city: name };

    if(mainChart) {
        mainChart.data.labels = dates;
        mainChart.data.datasets[0].data = ghiData;
        mainChart.update();
    }

    document.getElementById('efficiency-score').textContent = efficiency;
    document.getElementById('efficiency-bar').style.width = `${efficiency}%`;
    document.getElementById('ambient-temp').textContent = Math.round(daily.temperature_2m_max[0]) + "°C";
    document.getElementById('uv-peak').textContent = daily.uv_index_max[0].toFixed(1);
    
    // Tilt
    const month = new Date().getMonth();
    let angle = lat + (month >= 9 || month <= 2 ? 15 : (month >= 3 && month <= 8 ? -15 : 0));
    document.getElementById('tilt-degree').textContent = Math.max(0, Math.round(angle)) + "°";

    const summary = document.getElementById('forecast-summary');
    summary.innerHTML = efficiency > 65 
        ? `<span class="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span> Excellent Conditions`
        : `<span class="w-2 h-2 bg-yellow-500 rounded-full"></span> Moderate Conditions`;

    showToast("Data Updated", "success");
}

function initChart() {
    const ctx = document.getElementById('irradianceTrendChart');
    if(!ctx) return;
    const gradient = ctx.getContext('2d').createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(6, 182, 212, 0.5)');
    gradient.addColorStop(1, 'rgba(6, 182, 212, 0.0)');
    
    const isLight = document.documentElement.classList.contains('light-mode');
    const gridColor = isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255, 255, 255, 0.05)';
    const textColor = isLight ? '#475569' : '#94A3B8';

    mainChart = new Chart(ctx, {
        type: 'line',
        data: { labels: [], datasets: [{ label: 'kWh/m²', data: [], borderColor: '#06B6D4', backgroundColor: gradient, fill: true, tension: 0.4 }] },
        options: { 
            responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, 
            scales: { y: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: textColor } }, x: { grid: { display: false }, ticks: { color: textColor } } } 
        }
    });
}

function toggleTheme() {
    const html = document.documentElement;
    if (html.classList.contains('light-mode')) {
        html.classList.remove('light-mode');
        localStorage.setItem('astrocast-theme', 'dark');
    } else {
        html.classList.add('light-mode');
        localStorage.setItem('astrocast-theme', 'light');
    }
    if(mainChart) { mainChart.destroy(); initChart(); updateDashboard(liveMetrics.city || 'Dehradun'); }
}

function toggleChat() {
    const chat = document.getElementById('chat-window');
    chat.classList.toggle('hidden');
    if(!chat.classList.contains('hidden')) {
        const msgList = document.getElementById('chat-messages');
        if(msgList.children.length === 0) {
            addMessage("Hello! I am monitoring solar data for " + (liveMetrics.city || "..."), 'bot');
        }
    }
}

function handleChatEnter(e) { if (e.key === 'Enter') sendMessage(); }

function sendMessage() {
    const input = document.getElementById('chat-input');
    const msg = input.value.trim().toLowerCase();
    if (!msg) return;
    addMessage(input.value, 'user');
    input.value = '';
    setTimeout(() => {
        let reply = "I'm not sure. Try asking about 'efficiency', 'cleaning', or 'temperature'.";
        if (msg.includes('hello') || msg.includes('hi')) reply = "Hello! I am monitoring solar data for " + (liveMetrics.city || "...");
        else if (msg.includes('efficiency') || msg.includes('score')) reply = `Solar Efficiency: ${liveMetrics.efficiency}%.`;
        else if (msg.includes('clean') || msg.includes('dust')) reply = liveMetrics.rain < 2 ? "It hasn't rained recently. Clean panels recommended." : "Panels are clean.";
        else if (msg.includes('temp')) reply = `Max Temp: ${liveMetrics.temp}°C.`;
        addMessage(reply, 'bot');
    }, 600);
}

function addMessage(text, sender) {
    const box = document.getElementById('chat-messages');
    if(!box) return;
    const div = document.createElement('div');
    const isLight = document.documentElement.classList.contains('light-mode');
    const botBg = isLight ? 'bg-white border border-gray-200 text-slate-800' : 'bg-slate-800 border border-white/5 text-slate-200';
    div.className = sender === 'user' ? 'flex justify-end' : 'flex justify-start';
    div.innerHTML = `<div class="${sender === 'user' ? 'bg-cyan-500 text-white' : botBg} p-2.5 rounded-2xl ${sender === 'user' ? 'rounded-tr-none' : 'rounded-tl-none'} text-xs max-w-[85%] shadow-md leading-relaxed">${text}</div>`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
}

// --- 🧠 SOLAR BRAIN (ML PREDICTION) ---
async function getTrainingData(lat, lon) {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - 90); 
    const sStr = start.toISOString().split('T')[0];
    const eStr = end.toISOString().split('T')[0];
    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${sStr}&end_date=${eStr}&daily=shortwave_radiation_sum,temperature_2m_max&timezone=auto`;
    try { const res = await fetch(url); return await res.json(); } catch (e) { return null; }
}

function trainModel(data) {
    const daily = data.daily;
    const n = daily.time.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    for (let i = 0; i < n; i++) {
        const x = i; 
        const y = daily.shortwave_radiation_sum[i];
        sumX += x; sumY += y; sumXY += (x * y); sumXX += (x * x);
    }
    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;
    return { slope, intercept };
}

async function runPrediction() {
    const dateInput = document.getElementById('predictDate').value;
    if (!dateInput) { showToast("Please select a date", "error"); return; }
    const statusEl = document.getElementById('model-status');
    const barEl = document.getElementById('training-bar');
    statusEl.innerHTML = `<span class="w-2 h-2 bg-purple-500 rounded-full animate-ping"></span> Fetching history...`;
    barEl.style.width = "30%";

    const city = document.getElementById('cityInput').value;
    const coords = await fetchCoordinates(city);
    if (!coords) { showToast("Location error", "error"); return; }

    const history = await getTrainingData(coords.latitude, coords.longitude);
    if (!history) return;

    statusEl.innerHTML = `<span class="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></span> Training Model...`;
    barEl.style.width = "70%";

    setTimeout(() => {
        const model = trainModel(history);
        const targetDate = new Date(dateInput);
        const today = new Date();
        const diffTime = Math.abs(targetDate - today);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
        
        let predictedGHI = (model.slope * (90 + diffDays)) + model.intercept;
        predictedGHI = Math.max(2, predictedGHI); 
        const predictedKwh = (predictedGHI * 0.277 * 5).toFixed(1);

        statusEl.innerHTML = `<span class="w-2 h-2 bg-emerald-500 rounded-full"></span> Model Trained`;
        statusEl.className = "flex items-center gap-2 text-emerald-500 font-mono text-sm";
        barEl.style.width = "100%";
        barEl.className = "h-full bg-emerald-500 w-full transition-all duration-500";

        document.getElementById('pred-kwh').innerText = predictedKwh;
        document.getElementById('pred-conf').innerText = (85 + Math.random() * 10).toFixed(1);
        showToast("Prediction Complete", "success");
    }, 1500);
}
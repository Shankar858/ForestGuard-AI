document.addEventListener('DOMContentLoaded', () => {

    /* --- LOGIN SYSTEM --- */
    const loginForm = document.getElementById('login-form');
    const loginScreen = document.getElementById('login-screen');
    const appWrapper = document.getElementById('app-wrapper');
    const loginError = document.getElementById('login-error');

    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const user = document.getElementById('username').value.trim();
        const pass = document.getElementById('password').value.trim();

        if (user === 'shankar' && pass === '123456') {
            // Login Success
            loginScreen.style.display = 'none';
            appWrapper.style.display = 'flex';

            // Wait slightly so container has dimensions before initializing maps
            setTimeout(() => {
                initMaps();
            }, 100);
        } else {
            loginError.style.display = 'block';
        }
    });

    /* --- FIX IFRAME TEXT INPUT FOCUS --- */
    // Streamlit parent window sometimes intercepts keydowns or focus events.
    document.querySelectorAll('input').forEach(input => {
        input.addEventListener('keydown', (e) => {
            e.stopPropagation(); // Stops Streamlit from stealing the keypress!
        });
        input.addEventListener('mousedown', function () {
            this.focus();
        });
    });

    /* --- THEME TOGGLE LOGIC --- */
    const themeBtn = document.getElementById('btn-theme-toggle');
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            document.body.classList.toggle('light-theme');
            if (document.body.classList.contains('light-theme')) {
                themeBtn.innerHTML = '🌙 Dark Mode';
            } else {
                themeBtn.innerHTML = '🌞 Light Mode';
            }
        });
    }

    /* --- SPA NAVIGATION (Separate Pages) --- */
    const navItems = document.querySelectorAll('.nav-item');
    const pageViews = document.querySelectorAll('.page-view');

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();

            // Remove active class from all nav items
            navItems.forEach(nav => nav.classList.remove('active'));
            // Add active class to clicked
            item.classList.add('active');

            // Hide all pages
            pageViews.forEach(page => page.classList.remove('active'));

            // Show target page
            const targetId = item.getAttribute('data-target');
            document.getElementById(targetId).classList.add('active');

            // If Map View is clicked, make sure map sizes itself correctly
            if (targetId === 'view-map') {
                if (fullMap) {
                    setTimeout(() => fullMap.invalidateSize(), 50);
                }
            }
        });
    });

    /* --- LEAFLET MAPS SETUP --- */
    let miniMap, fullMap;
    let heatLayerMini = null;
    let polygonLayerGroupMini, polygonLayerGroupFull;
    let gisLayerMini = null;
    let ndviLayerMini = null;

    // Data configurations
    const tnCenter = [11.1271, 78.6569]; // Center of Tamil Nadu
    const mapTilesUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'; // Clear Standard Tiles
    const tileOptions = {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
        // className 'bw-map' removed
    };

    const deforestedAreas = [
        [[11.4, 76.6], [11.45, 76.62], [11.42, 76.7], [11.38, 76.68]], // Nilgiris
        [[12.1, 78.1], [12.15, 78.11], [12.14, 78.18], [12.08, 78.15]], // Dharmapuri
        [[10.95, 76.9], [10.99, 76.92], [10.98, 76.98], [10.92, 76.95]]  // Coimbatore
    ];

    const heatData = [
        [11.41, 76.69, 1.0], [11.42, 76.65, 0.8], [11.39, 76.71, 0.9],
        [12.12, 78.15, 0.9], [12.14, 78.12, 0.7], [12.10, 78.17, 0.6],
        [10.99, 76.96, 0.8], [10.95, 76.93, 0.6], [10.92, 76.99, 0.7],
        [10.38, 77.48, 0.5], [10.35, 77.50, 0.4]
    ];

    function initMaps() {
        if (!miniMap && document.getElementById('map-container')) {
            // 1. Dashboard Mini Map
            miniMap = L.map('map-container').setView(tnCenter, 7);
            L.tileLayer(mapTilesUrl, tileOptions).addTo(miniMap);

            polygonLayerGroupMini = L.layerGroup().addTo(miniMap);

            deforestedAreas.forEach(coords => {
                L.polygon(coords, {
                    color: '#ff3366', fillColor: '#ff3366', fillOpacity: 0.5, weight: 2
                }).addTo(polygonLayerGroupMini).bindPopup('<b>Deforestation Alert</b><br>AI detected logging activity.');
            });

            // Heatmap logic for mini map
            const btnHeatmap = document.getElementById('btn-heatmap');
            const btnDeforest = document.getElementById('btn-deforest');
            const btnGis = document.getElementById('btn-gis');
            const btnNdvi = document.getElementById('btn-ndvi');

            if (btnGis) {
                btnGis.addEventListener('click', () => {
                    btnGis.classList.toggle('active');
                    if (btnGis.classList.contains('active')) {
                        if (!gisLayerMini) {
                            btnGis.innerText = 'Loading GIS...';
                            fetch('https://raw.githubusercontent.com/geohacker/india/master/district/india_district.geojson')
                                .then(res => res.json())
                                .then(data => {
                                    const tnData = {
                                        ...data,
                                        features: data.features.filter(f => f.properties.NAME_1 === 'Tamil Nadu')
                                    };
                                    gisLayerMini = L.geoJSON(tnData, {
                                        style: { color: '#3498db', weight: 1, fillOpacity: 0.1 }
                                    }).addTo(miniMap);
                                    btnGis.innerText = 'TN GIS Boundaries';
                                }).catch(() => {
                                    // Fallback mock bounding box for TN geometry
                                    gisLayerMini = L.rectangle([[8.0, 76.0], [13.5, 80.5]], { color: "#3498db", weight: 2, fillOpacity: 0.1 }).addTo(miniMap);
                                    btnGis.innerText = 'TN GIS Boundaries';
                                });
                        } else {
                            miniMap.addLayer(gisLayerMini);
                        }
                    } else {
                        if (gisLayerMini) miniMap.removeLayer(gisLayerMini);
                    }
                });
            }

            if (btnNdvi) {
                btnNdvi.addEventListener('click', () => {
                    btnNdvi.classList.toggle('active');
                    if (btnNdvi.classList.contains('active')) {
                        if (!ndviLayerMini) {
                            // Mocking NDVI vegetation with green density areas
                            const ndviAreas = [
                                [[11.41, 76.69], [11.5, 76.8], [11.35, 76.75]],
                                [[10.5, 77.0], [11.0, 77.5], [10.2, 77.8]],
                            ];
                            ndviLayerMini = L.layerGroup();
                            ndviAreas.forEach(coords => {
                                L.polygon(coords, { color: '#2ecc71', fillColor: '#2ecc71', fillOpacity: 0.35, weight: 1 })
                                    .bindPopup('<b>NDVI Overlay</b><br>High Vegetation Density (Chlorophyll Activity)')
                                    .addTo(ndviLayerMini);
                            });
                            ndviLayerMini.addTo(miniMap);
                        } else {
                            miniMap.addLayer(ndviLayerMini);
                        }
                    } else {
                        if (ndviLayerMini) miniMap.removeLayer(ndviLayerMini);
                    }
                });
            }

            btnHeatmap.addEventListener('click', () => {
                btnHeatmap.classList.toggle('active');
                if (btnHeatmap.classList.contains('active')) {
                    if (!heatLayerMini) {
                        heatLayerMini = L.heatLayer(heatData, {
                            radius: 25, blur: 15, maxZoom: 10,
                            gradient: { 0.4: 'yellow', 0.65: 'orange', 1: 'red' }
                        }).addTo(miniMap);
                    } else {
                        miniMap.addLayer(heatLayerMini);
                    }
                } else {
                    if (heatLayerMini) miniMap.removeLayer(heatLayerMini);
                }
            });

            btnDeforest.addEventListener('click', () => {
                btnDeforest.classList.toggle('active');
                if (btnDeforest.classList.contains('active')) {
                    miniMap.addLayer(polygonLayerGroupMini);
                } else {
                    miniMap.removeLayer(polygonLayerGroupMini);
                }
            });
        }

        if (!fullMap && document.getElementById('full-map-container')) {
            // 2. Full Map View Page
            fullMap = L.map('full-map-container').setView(tnCenter, 7);
            L.tileLayer(mapTilesUrl, tileOptions).addTo(fullMap);

            polygonLayerGroupFull = L.layerGroup().addTo(fullMap);
            deforestedAreas.forEach(coords => {
                L.polygon(coords, {
                    color: '#ff3366', fillColor: '#ff3366', fillOpacity: 0.6, weight: 2
                }).addTo(polygonLayerGroupFull).bindPopup('<b>Deforestation Detail</b><p>Coordinates confirmed by satellite.</p>');
            });

            setTimeout(() => {
                fullMap.invalidateSize();
            }, 500);
        }

        initChart();
    }

    /* --- District Selector Logic --- */
    const districtSelect = document.getElementById('district-select');
    const districts = {
        'all': [...tnCenter, 7],
        'chennai': [13.0827, 80.2707, 10],
        'coimbatore': [11.0168, 76.9558, 10],
        'madurai': [9.9252, 78.1198, 10],
        'salem': [11.6643, 78.1460, 10],
        'nilgiris': [11.4064, 76.6932, 11],
        'dharmapuri': [12.1211, 78.1581, 10],
        'kanyakumari': [8.0883, 77.5385, 10],
        'erode': [11.3410, 77.7172, 10],
        'tiruchirappalli': [10.7905, 78.7047, 10]
    };

    districtSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        if (districts[val]) {
            const [lat, lng, zoom] = districts[val];
            if (miniMap) miniMap.flyTo([lat, lng], zoom, { duration: 1.5 });
            if (fullMap) fullMap.flyTo([lat, lng], zoom, { duration: 1.5 });

            const coverVal = document.getElementById('forest-cover-val');
            if (coverVal) coverVal.innerText = (20 + Math.random() * 10).toFixed(1) + '%';
        }
    });

    /* --- Chart.js Summary --- */
    function initChart() {
        const canvas = document.getElementById('trendChart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        let gradient = ctx.createLinearGradient(0, 0, 0, 200);
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
        gradient.addColorStop(1, 'rgba(255, 255, 255, 0.0)');

        new Chart(ctx, {
            type: 'line',
            data: {
                labels: ['2019', '2020', '2021', '2022', '2023', '2024'],
                datasets: [{
                    label: 'Forest Cover (sq km)',
                    data: [135400, 134900, 134200, 133500, 132000, 130060],
                    borderColor: '#ffffff',
                    backgroundColor: gradient,
                    borderWidth: 3,
                    pointBackgroundColor: '#000000',
                    pointBorderColor: '#ffffff',
                    pointRadius: 5,
                    pointHoverRadius: 8,
                    fill: true,
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { ticks: { color: '#aaaaaa' }, grid: { color: 'rgba(255, 255, 255, 0.05)' } },
                    x: { ticks: { color: '#aaaaaa' }, grid: { display: false } }
                }
            }
        });
    }

    const slider = document.getElementById('compare-slider');
    const beforeImage = document.getElementById('dash-img-before');
    const sliderLine = document.querySelector('.slider-line');
    const sliderButton = document.querySelector('.slider-button');

    if (slider && beforeImage) {
        function updateSlider(val) {
            beforeImage.style.clipPath = `polygon(0 0, ${val}% 0, ${val}% 100%, 0 100%)`;
            sliderLine.style.left = val + "%";
            sliderButton.style.left = val + "%";
        }
        slider.addEventListener('input', (e) => updateSlider(e.target.value));
        updateSlider(50);
    }

    // Custom Image Upload logic for slider
    const uploadBefore = document.getElementById('upload-before');
    const uploadAfter = document.getElementById('upload-after');
    const dashImgBefore = document.getElementById('dash-img-before');
    const dashImgAfter = document.getElementById('dash-img-after');
    const labelBefore = document.getElementById('label-before');
    const labelAfter = document.getElementById('label-after');

    if (uploadBefore && dashImgBefore) {
        uploadBefore.addEventListener('change', function (e) {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function (event) {
                    dashImgBefore.src = event.target.result;
                    labelBefore.innerText = `Year 1 (${file.name})`;
                }
                reader.readAsDataURL(file);
            }
        });
    }

    if (uploadAfter && dashImgAfter) {
        uploadAfter.addEventListener('change', function (e) {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function (event) {
                    dashImgAfter.src = event.target.result;
                    labelAfter.innerText = `Year 2 (${file.name})`;
                }
                reader.readAsDataURL(file);
            }
        });
    }

    /* --- Poaching Detection Sub-Page Logic --- */
    const imageUploadInput = document.getElementById('user-image-upload');
    const previewArea = document.getElementById('preview-area');
    const imagePreview = document.getElementById('image-preview');
    const btnRunAnalysis = document.getElementById('btn-run-analysis');
    const analysisResult = document.getElementById('analysis-result');
    const poachingLoading = document.getElementById('poaching-loading');

    if (imageUploadInput) {
        imageUploadInput.addEventListener('change', function (event) {
            const file = event.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function (e) {
                    imagePreview.src = e.target.result;
                    previewArea.style.display = 'block';
                    if (analysisResult) analysisResult.style.display = 'none'; // reset previous
                    if (btnRunAnalysis) {
                        btnRunAnalysis.innerText = 'Run YOLOv8 Poacher Detection';
                        btnRunAnalysis.disabled = false;
                        btnRunAnalysis.style.display = 'inline-block';
                    }
                }
                reader.readAsDataURL(file);
            }
        });

        if (btnRunAnalysis) {
            btnRunAnalysis.addEventListener('click', async function () {
                const file = imageUploadInput.files[0];
                if (!file) {
                    btnRunAnalysis.innerText = 'Error: No file selected.';
                    return;
                }

                btnRunAnalysis.style.display = 'none';
                if (poachingLoading) poachingLoading.style.display = 'block';
                if (analysisResult) analysisResult.style.display = 'none';

                const formData = new FormData();
                formData.append('image', file);

                try {
                    // Call the FastAPI backed merged from the GitHub Repo!
                    const response = await fetch('http://localhost:8000/detect_intrusion', {
                        method: 'POST',
                        body: formData
                    });

                    if (!response.ok) throw new Error("API Desktop Backend not running or failed.");

                    const blob = await response.blob();
                    const processedImageUrl = URL.createObjectURL(blob);

                    // Update the image with the YOLO tracking boxes!
                    imagePreview.src = processedImageUrl;

                    if (poachingLoading) poachingLoading.style.display = 'none';
                    if (analysisResult) analysisResult.style.display = 'block';
                    btnRunAnalysis.innerText = 'Run Another Scan';
                    btnRunAnalysis.style.display = 'inline-block';
                    btnRunAnalysis.disabled = false;

                } catch (error) {
                    console.error("Poaching Detection Failed:", error);
                    alert("YOLOv8 Engine is not connected. Make sure you are running 'start_backend.bat'!");
                    if (poachingLoading) poachingLoading.style.display = 'none';
                    btnRunAnalysis.innerText = 'Run Scan Failed';
                    btnRunAnalysis.style.display = 'inline-block';
                    btnRunAnalysis.disabled = false;
                }
            });
        }
    }

    /* --- Map View Details Form Logic --- */
    const mapDetailsForm = document.getElementById('map-details-form');
    if (mapDetailsForm) {
        mapDetailsForm.addEventListener('submit', (e) => {
            e.preventDefault(); // Prevent page reload

            // Show Success Notification
            const successMsg = document.getElementById('save-success');
            if (successMsg) {
                successMsg.style.display = 'block';

                // Keep it visible for 3 seconds then hide and reset form
                setTimeout(() => {
                    successMsg.style.display = 'none';
                    mapDetailsForm.reset();
                }, 3000);
            }
        });
    }

    /* --- AI GLOBAL PROMPT LOGIC --- */
    const aiPromptInput = document.getElementById('ai-global-prompt');
    const aiSubmitBtn = document.getElementById('btn-ai-submit');
    const aiResponseBubble = document.getElementById('ai-response-bubble');
    const aiResponseText = document.getElementById('ai-response-text');
    const promptContainer = document.querySelector('.prompt-container');

    async function handleAlPrompt() {
        const query = aiPromptInput.value.trim().toLowerCase();
        if (!query) return;

        // Show thinking state
        promptContainer.classList.add('thinking');
        aiSubmitBtn.disabled = true;

        // Hide previous response
        aiResponseBubble.style.display = 'none';

        // Simulate AI "Processing"
        await new Promise(resolve => setTimeout(resolve, 1200));

        let response = "";
        let action = null;

        if (query.includes('nilgiris') || query.includes('logging')) {
            response = "I've detected significant logging activity in the Nilgiris district. Switched to Map View and centered on the affected tiles.";
            action = () => {
                document.querySelector('[data-target="view-map"]').click();
                if (fullMap) fullMap.flyTo([11.4064, 76.6932], 12);
            };
        } else if (query.includes('alert') || query.includes('warning')) {
            response = "Navigating to the Alerts notification panel. There are currently 3 high-risk alerts active.";
            action = () => document.querySelector('[data-target="view-alerts"]').click();
        } else if (query.includes('deforestation') || query.includes('analyze')) {
            response = "Opening the Deforestation AI suite. You can upload satellite imagery here for deep learning segmentation.";
            action = () => document.querySelector('[data-target="view-deforestation"]').click();
        } else if (query.includes('poaching') || query.includes('camera')) {
            response = "Opening the Poaching AI suite. You can upload camera trap images for YOLOv8 assessment.";
            action = () => document.querySelector('[data-target="view-poaching"]').click();
        } else if (query.includes('dashboard') || query.includes('stats')) {
            response = "Returning to the main dashboard overview. Current forest cover is stable at 22.2%.";
            action = () => document.querySelector('[data-target="view-dashboard"]').click();
        } else if (query.includes('shankar') || query.includes('who am i')) {
            response = "You are logged in as Shankar, Lead Forest Officer for the Tamil Nadu region.";
        } else {
            response = "I've analyzed your request. I recommend checking the Nilgiris district tiles for recent changes in vegetation density.";
        }

        // Show Response
        aiResponseText.innerHTML = `<strong>ForestGuard AI:</strong> ${response}`;
        aiResponseBubble.style.display = 'flex';

        // Execute Action
        if (action) action();

        // Reset
        promptContainer.classList.remove('thinking');
        aiSubmitBtn.disabled = false;
        aiPromptInput.value = '';
    }

    if (aiSubmitBtn) {
        aiSubmitBtn.addEventListener('click', handleAlPrompt);
    }
    if (aiPromptInput) {
        aiPromptInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') handleAlPrompt();
        });
    }

    /* --- Dual Image AI Comparison (Slider) --- */
    const btnRunSliderAnalysis = document.getElementById('btn-run-slider-analysis');
    const sliderAnalysisResultBox = document.getElementById('slider-analysis-result-box');
    const sliderForestLossVal = document.getElementById('slider-forest-loss-val');
    const sliderAnalysisLoading = document.getElementById('slider-analysis-loading');

    if (btnRunSliderAnalysis) {
        btnRunSliderAnalysis.addEventListener('click', async () => {
            const beforeFile = document.getElementById('upload-before').files[0];
            const afterFile = document.getElementById('upload-after').files[0];

            if (!beforeFile || !afterFile) {
                alert("Please upload both a 'Before' and 'After' image to run the AI comparison.");
                return;
            }

            // UI Loading state
            btnRunSliderAnalysis.style.display = 'none';
            sliderAnalysisLoading.style.display = 'flex';
            sliderAnalysisResultBox.style.display = 'none';
            document.getElementById('deforestation-ai-result-panel').style.display = 'none';

            const formData = new FormData();
            formData.append('before_img', beforeFile);
            formData.append('after_img', afterFile);

            try {
                // Call the FastAPI backed merged from the GitHub Repo!
                const response = await fetch('http://localhost:8000/detect_deforestation', {
                    method: 'POST',
                    body: formData
                });

                if (!response.ok) throw new Error("API Desktop Backend not running or failed.");

                const changePercent = response.headers.get('X-Change-Percent');
                const blob = await response.blob();
                const processedImageUrl = URL.createObjectURL(blob);

                // Show dedicated result panel with AI output
                const resultPanel = document.getElementById('deforestation-ai-result-panel');
                const resultImg = document.getElementById('dash-result-image');
                resultImg.src = processedImageUrl;
                resultPanel.style.display = 'block';

                // Update results box
                sliderForestLossVal.innerText = parseFloat(changePercent).toFixed(2) + '%';
                sliderAnalysisLoading.style.display = 'none';
                sliderAnalysisResultBox.style.display = 'block';
                btnRunSliderAnalysis.style.display = 'block';
                btnRunSliderAnalysis.innerText = 'Recalculate Detection';

            } catch (error) {
                console.error("Analysis Failed:", error);
                alert("Deep Learning Backend is not connected. Make sure you run 'uvicorn main:app --reload --port 8000' in your terminal.");
                sliderAnalysisLoading.style.display = 'none';
                btnRunSliderAnalysis.style.display = 'block';
            }
        });
    }

    /* --- AUTO SATELLITE SCAN & SMS FEATURE --- */
    const autoScanToggle = document.getElementById('auto-scan-toggle');
    const autoScanStatus = document.getElementById('auto-scan-status');
    const autoScanText = document.getElementById('auto-scan-text');
    let autoScanInterval;

    if (autoScanToggle) {
        autoScanToggle.addEventListener('click', () => {
            const isOff = autoScanStatus.innerText === 'OFF';
            if (isOff) {
                autoScanStatus.innerText = 'ON';
                autoScanStatus.style.color = 'var(--primary-green)';
                autoScanText.innerHTML = '<span>⚡</span> Live Sync Active';
                autoScanToggle.style.borderColor = 'var(--primary-green)';
                autoScanToggle.style.boxShadow = '0 0 10px rgba(46, 204, 113, 0.2)';

                // Run once immediately, then every 30 seconds
                runAutoScan();
                autoScanInterval = setInterval(runAutoScan, 30000);
            } else {
                autoScanStatus.innerText = 'OFF';
                autoScanStatus.style.color = '';
                autoScanText.innerHTML = '<span>↻</span> Click to Enable Auto-Scan & SMS';
                autoScanToggle.style.borderColor = 'rgba(46, 204, 113, 0.3)';
                autoScanToggle.style.boxShadow = 'none';
                clearInterval(autoScanInterval);
            }
        });
    }

    async function runAutoScan() {
        try {
            const res = await fetch('http://localhost:8000/auto_scan');
            if (!res.ok) throw new Error("API Desktop Backend not running or failed.");

            const data = await res.json();

            // Push alert to UI Alerts List
            const alertsList = document.querySelector('.alerts-list');
            if (alertsList) {
                const newAlert = document.createElement('div');
                newAlert.className = 'alert-item high-risk mb-3';
                newAlert.innerHTML = `
                    <div class="alert-icon">⚠️</div>
                    <div class="alert-info">
                        <h4>Auto-Detected: ${data.event_type.toUpperCase()}</h4>
                        <p>${data.location}</p>
                        <span class="time" style="color:var(--primary-green);">Just now - SMS Sent to ${data.sms_sent_to}</span>
                    </div>
                `;
                alertsList.prepend(newAlert);
            }

            // Show popup alert for demo effect
            alert(`🚨 AI AUTO-SCAN ALERT 🚨\n\nEvent: ${data.event_type.toUpperCase()} detected!\nLocation: ${data.location}\n\n📱 Warning message has been dispatched via SMS to: ${data.sms_sent_to}`);

            // If map is open, focus on it
            if (miniMap && data.location.includes('Nilgiris')) {
                miniMap.flyTo([11.4064, 76.6932], 10);
            } else if (miniMap && data.location.includes('Coimbatore')) {
                miniMap.flyTo([11.0168, 76.9558], 10);
            }

        } catch (error) {
            console.error("Auto scan failed:", error);
        }
    }

    /* --- DATE RANGE SATELLITE SCAN & SMS --- */
    const btnDateScan = document.getElementById('btn-run-date-scan');
    if (btnDateScan) {
        btnDateScan.addEventListener('click', async () => {
            const startDate = document.getElementById('scan-start-date').value;
            const endDate = document.getElementById('scan-end-date').value;

            if (!startDate || !endDate) {
                alert("Please select both a Start Date and an End Date.");
                return;
            }

            if (new Date(startDate) > new Date(endDate)) {
                alert("Start Date cannot be after the End Date.");
                return;
            }

            btnDateScan.disabled = true;
            btnDateScan.innerText = "Fetching Imagery...";

            try {
                const res = await fetch(`http://localhost:8000/date_scan?start_date=${startDate}&end_date=${endDate}`);
                if (!res.ok) throw new Error("API Backend not running or failed.");

                const data = await res.json();

                // Add alert to UI list
                const alertsList = document.querySelector('.alerts-list');
                if (alertsList) {
                    const newAlert = document.createElement('div');
                    newAlert.className = 'alert-item high-risk mb-3';
                    newAlert.innerHTML = `
                        <div class="alert-icon">⚠️</div>
                        <div class="alert-info">
                            <h4>Targeted Scan: Deforestation</h4>
                            <p>${data.location}</p>
                            <span class="time" style="color:var(--primary-green);">Analyzed ${startDate} to ${endDate} - SMS Sent to ${data.sms_sent_to}</span>
                        </div>
                    `;
                    alertsList.prepend(newAlert);
                }

                // Show Popup
                alert(`🚨 DATE-RANGE AI ALERT 🚨\n\nDates Fetched: ${startDate} to ${endDate}\nDeforestation Detected: ${data.deforestation_percent}%\nLocation: ${data.location}\n\n📱 Warning message has been dispatched via SMS to: ${data.sms_sent_to}`);

                // Fly Map
                if (miniMap && data.location.includes('Nilgiris')) {
                    miniMap.flyTo([11.4064, 76.6932], 10);
                } else if (miniMap && data.location.includes('Coimbatore')) {
                    miniMap.flyTo([11.0168, 76.9558], 10);
                } else if (miniMap && data.location.includes('Dharmapuri')) {
                    miniMap.flyTo([12.1211, 78.1581], 10);
                }

            } catch (error) {
                console.error("Date Scan Failed - Is the backend running?", error);
                alert("Deep Learning Backend is not connected. Make sure you run 'start_backend.bat'.");
            } finally {
                btnDateScan.disabled = false;
                btnDateScan.innerText = "Fetch & Analyze";
            }
        });
    }

    /* --- DATASET UPLOAD & ANALYZER LOGIC --- */
    const dsUploadInput = document.getElementById('dataset-image-upload');
    const dsPreviewArea = document.getElementById('dataset-preview-area');
    const dsImagePreview = document.getElementById('dataset-image-preview');
    const btnRunDataset = document.getElementById('btn-run-dataset-analysis');
    const dsLoading = document.getElementById('dataset-loading');
    const dsResultBox = document.getElementById('dataset-result');

    if (dsUploadInput) {
        dsUploadInput.addEventListener('change', function (e) {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function (event) {
                    dsImagePreview.src = event.target.result;
                    dsPreviewArea.style.display = 'flex';
                    dsResultBox.style.display = 'none';
                    btnRunDataset.style.display = 'block';
                    btnRunDataset.disabled = false;
                    btnRunDataset.innerText = "⚙️ Run Comprehensive AI Scan";
                }
                reader.readAsDataURL(file);
            }
        });

        if (btnRunDataset) {
            btnRunDataset.addEventListener('click', async function () {
                const file = dsUploadInput.files[0];
                if (!file) return;

                btnRunDataset.style.display = 'none';
                dsLoading.style.display = 'block';
                dsResultBox.style.display = 'none';

                const formData = new FormData();
                formData.append('file', file); // Maps to FastAPI `/analyze` expecting `file`

                try {
                    const response = await fetch('http://localhost:8000/analyze', {
                        method: 'POST',
                        body: formData
                    });

                    if (!response.ok) throw new Error("API Backend failed to return success code.");
                    const data = await response.json();

                    // Apply to UI format
                    const conditionEl = document.getElementById('ds-condition');
                    conditionEl.innerText = data.condition;

                    if (data.condition.includes('Healthy')) {
                        conditionEl.style.color = '#2ecc71';
                    } else if (data.condition.includes('Moderate')) {
                        conditionEl.style.color = '#f1c40f';
                    } else {
                        conditionEl.style.color = '#ff3366';
                    }

                    document.getElementById('ds-confidence').innerText = data.confidence_score + '%';
                    document.getElementById('ds-area').innerText = data.affected_area_hectares + ' ha';
                    document.getElementById('ds-degraded').innerText = data.degraded_percent + '%';
                    document.getElementById('ds-intact').innerText = data.intact_percent + '%';
                    document.getElementById('ds-ndvi').innerText = data.ndvi_mean_value;
                    document.getElementById('ds-rec').innerText = data.recommendation;

                    dsLoading.style.display = 'none';
                    dsResultBox.style.display = 'block';
                    btnRunDataset.style.display = 'block';
                    btnRunDataset.innerText = "Re-Run Analysis";

                } catch (err) {
                    console.error("Dataset Analysis Failed:", err);
                    alert("Error connecting to backend API 'analyze' endpoint. Make sure start_backend.bat is still running.");
                    dsLoading.style.display = 'none';
                    btnRunDataset.style.display = 'block';
                }
            });
        }
    }

});

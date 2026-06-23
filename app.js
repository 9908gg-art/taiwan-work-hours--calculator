/* ==========================================================================
   JavaScript 應用邏輯 - 台灣工時與加班費計算機
   支援 LocalStorage 儲存、台灣勞基法加班計算與列印優化
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    const daysContainer = document.getElementById('days-container');
    const baseWageInput = document.getElementById('base-wage');
    const standardHoursInput = document.getElementById('standard-hours');
    
    const statTotalSalary = document.getElementById('stat-total-salary');
    const statTotalHours = document.getElementById('stat-total-hours');
    const statNormalPay = document.getElementById('stat-normal-pay');
    const statOtHours = document.getElementById('stat-ot-hours');
    const statOtPay = document.getElementById('stat-ot-pay');
    
    const btnClearAll = document.getElementById('btn-clear-all');
    const btnExportPrint = document.getElementById('btn-export-print');

    // 星期定義
    const weekdays = [
        { key: 'mon', name: '星期一', isWeekend: false },
        { key: 'tue', name: '星期二', isWeekend: false },
        { key: 'wed', name: '星期三', isWeekend: false },
        { key: 'thu', name: '星期四', isWeekend: false },
        { key: 'fri', name: '星期五', isWeekend: false },
        { key: 'sat', name: '星期六', isWeekend: true },
        { key: 'sun', name: '星期日', isWeekend: true }
    ];

    // 初始化本地資料或建立預設結構
    let timesheetData = loadFromLocalStorage() || {};

    // 1. 動態渲染每日工時輸入列
    function renderDays() {
        daysContainer.innerHTML = '';
        
        weekdays.forEach(day => {
            const dayData = timesheetData[day.key] || { start: '', end: '', break: '60' };
            const rowClass = day.isWeekend ? 'day-row weekend' : 'day-row';
            
            const rowHtml = `
                <div class="${rowClass}" data-day="${day.key}">
                    <div class="day-name">${day.name}</div>
                    
                    <div class="day-inputs">
                        <label>上班時間</label>
                        <input type="time" class="input-start" value="${dayData.start}">
                    </div>
                    
                    <div class="day-inputs">
                        <label>下班時間</label>
                        <input type="time" class="input-end" value="${dayData.end}">
                    </div>
                    
                    <div class="day-inputs">
                        <label>休息扣除 (分鐘)</label>
                        <input type="number" class="input-break" value="${dayData.break}" min="0" step="5">
                    </div>
                    
                    <div class="day-total">
                        <span class="hours-val" id="total-${day.key}">0.0</span>
                        <span class="hours-label">工時 (小時)</span>
                    </div>
                </div>
            `;
            
            daysContainer.insertAdjacentHTML('beforeend', rowHtml);
        });

        // 綁定事件監聽器至所有輸入框
        bindInputEvents();
        // 執行首次計算
        calculateAll();
    }

    // 2. 綁定輸入監聽事件
    function bindInputEvents() {
        const inputs = daysContainer.querySelectorAll('input');
        inputs.forEach(input => {
            input.addEventListener('input', () => {
                updateDataFromInputs();
                calculateAll();
            });
        });

        baseWageInput.addEventListener('input', calculateAll);
        standardHoursInput.addEventListener('input', calculateAll);
    }

    // 3. 從輸入框更新資料並儲存
    function updateDataFromInputs() {
        const rows = daysContainer.querySelectorAll('.day-row');
        rows.forEach(row => {
            const dayKey = row.getAttribute('data-day');
            const startVal = row.querySelector('.input-start').value;
            const endVal = row.querySelector('.input-end').value;
            const breakVal = row.querySelector('.input-break').value;

            timesheetData[dayKey] = {
                start: startVal,
                end: endVal,
                break: breakVal
            };
        });
        saveToLocalStorage();
    }

    // 4. 精確計算工時與加班薪資 (依勞基法規)
    function calculateAll() {
        const baseWage = parseFloat(baseWageInput.value) || 0;
        const standardHours = parseFloat(standardHoursInput.value) || 8;
        
        let grandTotalHours = 0;
        let grandTotalNormalPay = 0;
        let grandTotalOtHours = 0;
        let grandTotalOtPay = 0;

        weekdays.forEach(day => {
            const dayKey = day.key;
            const data = timesheetData[dayKey] || { start: '', end: '', break: '60' };
            const totalElement = document.getElementById(`total-${dayKey}`);
            
            if (!data.start || !data.end) {
                totalElement.textContent = '0.0';
                return;
            }

            // 計算起迄分鐘差
            const [startHour, startMin] = data.start.split(':').map(Number);
            const [endHour, endMin] = data.end.split(':').map(Number);
            
            let totalMinutes = (endHour * 60 + endMin) - (startHour * 60 + startMin);
            
            // 處理跨子夜情況 (如大夜班)
            if (totalMinutes < 0) {
                totalMinutes += 24 * 60;
            }

            // 扣除休息時間
            const breakMinutes = parseFloat(data.break) || 0;
            let actualMinutes = Math.max(0, totalMinutes - breakMinutes);
            
            // 轉換為十進位制小時
            const actualHours = parseFloat((actualMinutes / 60).toFixed(2));
            totalElement.textContent = actualHours.toFixed(1);
            
            if (actualHours > 0) {
                grandTotalHours += actualHours;
                
                // 計算正常工時與加班工時
                let normalHours = 0;
                let otFirst2Hours = 0; // 加班前 2 小時 (時薪 x 1.34)
                let otNextHours = 0;   // 加班超出 2 小時 (時薪 x 1.67)

                if (actualHours <= standardHours) {
                    normalHours = actualHours;
                } else {
                    normalHours = standardHours;
                    const otHours = actualHours - standardHours;
                    
                    if (otHours <= 2) {
                        otFirst2Hours = otHours;
                    } else {
                        otFirst2Hours = 2;
                        otNextHours = otHours - 2;
                    }
                }

                // 計算薪資
                const dailyNormalPay = normalHours * baseWage;
                const dailyOtPay = (otFirst2Hours * baseWage * (4/3)) + (otNextHours * baseWage * (5/3));

                grandTotalNormalPay += dailyNormalPay;
                grandTotalOtHours += (otFirst2Hours + otNextHours);
                grandTotalOtPay += dailyOtPay;
            }
        });

        // 四捨五入薪資金額
        const totalSalary = Math.round(grandTotalNormalPay + grandTotalOtPay);
        grandTotalNormalPay = Math.round(grandTotalNormalPay);
        grandTotalOtPay = Math.round(grandTotalOtPay);

        // 更新 UI 數據面版
        statTotalSalary.textContent = `$ ${totalSalary.toLocaleString()}`;
        statTotalHours.innerHTML = `${grandTotalHours.toFixed(1)} <span class="unit">小時</span>`;
        statNormalPay.textContent = `$ ${grandTotalNormalPay.toLocaleString()}`;
        statOtHours.innerHTML = `${grandTotalOtHours.toFixed(1)} <span class="unit">小時</span>`;
        statOtPay.textContent = `$ ${grandTotalOtPay.toLocaleString()}`;
    }

    // 5. 本地儲存 LocalStorage 讀寫函數
    function saveToLocalStorage() {
        localStorage.setItem('taiwan_time_data_v1', JSON.stringify({
            baseWage: baseWageInput.value,
            standardHours: standardHoursInput.value,
            timesheet: timesheetData
        }));
    }

    function loadFromLocalStorage() {
        try {
            const raw = localStorage.getItem('taiwan_time_data_v1');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed.baseWage) baseWageInput.value = parsed.baseWage;
                if (parsed.standardHours) standardHoursInput.value = parsed.standardHours;
                return parsed.timesheet;
            }
        } catch (e) {
            console.error('讀取 LocalStorage 出錯', e);
        }
        return null;
    }

    // 6. 清空按鈕事件
    btnClearAll.addEventListener('click', () => {
        if (confirm('確定要清空本週所有輸入的工時資料嗎？')) {
            timesheetData = {};
            localStorage.removeItem('taiwan_time_data_v1');
            
            // 重設輸入框值
            const rows = daysContainer.querySelectorAll('.day-row');
            rows.forEach(row => {
                row.querySelector('.input-start').value = '';
                row.querySelector('.input-end').value = '';
                row.querySelector('.input-break').value = '60';
            });
            
            calculateAll();
        }
    });

    // 7. 預覽與列印簽到表優化
    btnExportPrint.addEventListener('click', () => {
        // 在列印前，將所有 input 的最新 typed 值寫入 value 屬性中，否則部分瀏覽器在列印時會遺失填寫的值。
        const inputs = document.querySelectorAll('input');
        inputs.forEach(input => {
            input.setAttribute('value', input.value);
        });

        // 觸發系統列印介面 (搭配 CSS @media print 就會變成精美的表格簽到單)
        window.print();
    });

    // 初始化並啟動
    renderDays();
});

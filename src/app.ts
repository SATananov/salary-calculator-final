import { Dealer, Location, CalculationResult, ExcelRow, HistoryEntry } from './types.js';
import { loadDealers, addDealer, removeDealer, saveDealers, loadLocations, addLocation, removeLocation, getDealersByLocation, loadHistory, addHistoryEntry, removeHistoryEntry, clearHistory, getHistoryByLocation } from './storage.js';
import { calculateForAllDealers } from './calculator.js';
import * as UI from './ui.js';

// Деклариране на XLSX (зарежда се от CDN)
declare const XLSX: any;
declare const Chart: any;
declare const pdfMake: any;

// Състояние на приложението
let dealers: Dealer[] = [];
let locations: Location[] = [];
let results: CalculationResult[] = [];
let history: HistoryEntry[] = [];
let selectedLocationId: number | null = null;
let isManageLocationsVisible: boolean = false;
let turnoverChart: any = null;
let bonusChart: any = null;

// Инициализация
function init(): void {
    // Зареждане на данните от localStorage
    locations = loadLocations();
    dealers = loadDealers();
    history = loadHistory();
    
    // Попълване на dropdown за избор на обект
    populateLocationSelector();
    
    // Рендериране на обектите в управлението
    UI.renderLocations(locations, handleRemoveLocation);
    
    // Задаване на текущия месец и година
    UI.setDefaultMonthYear();
    
    // Закачане на event listeners
    setupEventListeners();
    
    console.log('Приложението е заредено успешно!');
    console.log(`Заредени ${locations.length} обекта и ${dealers.length} дилъра`);
}

// Попълване на dropdown за избор на обект
function populateLocationSelector(): void {
    const selector = document.getElementById('locationSelector') as HTMLSelectElement;
    if (!selector) return;
    
    // Групиране на обекти по тип
    const offices = locations.filter(l => l.type === 'office');
    const warehouses = locations.filter(l => l.type === 'warehouse');
    const stores = locations.filter(l => l.type === 'store');
    
    let html = '<option value="">-- Избери обект --</option>';
    
    if (offices.length > 0) {
        html += '<optgroup label="🏢 Офиси">';
        offices.forEach(loc => {
            html += `<option value="${loc.id}">${loc.name} — ${loc.city}</option>`;
        });
        html += '</optgroup>';
    }
    
    if (warehouses.length > 0) {
        html += '<optgroup label="📦 Складове">';
        warehouses.forEach(loc => {
            html += `<option value="${loc.id}">${loc.name} — ${loc.city}</option>`;
        });
        html += '</optgroup>';
    }
    
    if (stores.length > 0) {
        html += '<optgroup label="🏪 Търговски обекти">';
        stores.forEach(loc => {
            html += `<option value="${loc.id}">${loc.name} — ${loc.city}</option>`;
        });
        html += '</optgroup>';
    }
    
    selector.innerHTML = html;
}

// Настройка на event listeners
function setupEventListeners(): void {
    // Dropdown за избор на обект
    const locationSelector = document.getElementById('locationSelector');
    locationSelector?.addEventListener('change', handleLocationSelect);
    
    // Бутон за управление на обекти
    const manageBtn = document.getElementById('btnManageLocations');
    manageBtn?.addEventListener('click', toggleManageLocations);
    
    // Бутон за добавяне на обект
    const addLocationBtn = document.getElementById('btnAddLocation');
    addLocationBtn?.addEventListener('click', handleAddLocation);
    
    // Бутон за добавяне на дилър
    const addDealerBtn = document.getElementById('btnAddDealer');
    addDealerBtn?.addEventListener('click', handleAddDealer);
    
    // Бутон за изчисляване
    const calculateBtn = document.getElementById('btnCalculate');
    calculateBtn?.addEventListener('click', handleCalculate);
    
    // Бутон за изчистване
    const clearBtn = document.getElementById('btnClear');
    clearBtn?.addEventListener('click', handleClear);
    
    // Бутон за експорт
    const exportBtn = document.getElementById('btnExport');
    exportBtn?.addEventListener('click', handleExport);
    
    // Качване на Excel файл
    const excelUpload = document.getElementById('excelUpload');
    excelUpload?.addEventListener('change', handleExcelUpload);
    
    // Сваляне на шаблон
    const templateBtn = document.getElementById('btnDownloadTemplate');
    templateBtn?.addEventListener('click', handleDownloadTemplate);
    
    // === НОВИ БУТОНИ ===
    
    // Бутон за показване на история
    const showHistoryBtn = document.getElementById('btnShowHistory');
    showHistoryBtn?.addEventListener('click', handleShowHistory);
    
    // Бутон за запазване в историята
    const saveHistoryBtn = document.getElementById('btnSaveHistory');
    saveHistoryBtn?.addEventListener('click', handleSaveHistory);
    
    // Бутон за PDF фишове
    const printPDFBtn = document.getElementById('btnPrintPDF');
    printPDFBtn?.addEventListener('click', handlePrintPDF);
    
    // Бутон за симулатор
    const simulatorBtn = document.getElementById('btnSimulator');
    simulatorBtn?.addEventListener('click', handleShowSimulator);
    
    // Бутон за затваряне на симулатор
    const closeSimulatorBtn = document.getElementById('btnCloseSimulator');
    closeSimulatorBtn?.addEventListener('click', handleCloseSimulator);
    
    // Бутон за изчисление в симулатор
    const simulateBtn = document.getElementById('btnSimulate');
    simulateBtn?.addEventListener('click', handleSimulate);
    
    // Бутон за изчистване на история
    const clearHistoryBtn = document.getElementById('btnClearHistory');
    clearHistoryBtn?.addEventListener('click', handleClearHistory);
    
    // Бутон за сравнение
    const compareBtn = document.getElementById('btnCompare');
    compareBtn?.addEventListener('click', handleCompare);
    
    // Табове
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', handleTabClick);
    });
    
    // Enter key за добавяне на дилър
    const dealerInputs = ['#dealerName', '#coefGeneral', '#coefPersonal'];
    dealerInputs.forEach(selector => {
        const input = document.querySelector(selector);
        input?.addEventListener('keypress', (e) => {
            if ((e as KeyboardEvent).key === 'Enter') {
                handleAddDealer();
            }
        });
    });
}

// ==================== LOCATION SELECTION ====================

function handleLocationSelect(e: Event): void {
    const select = e.target as HTMLSelectElement;
    const locationId = select.value ? parseInt(select.value) : null;
    
    selectedLocationId = locationId;
    
    const mainInterface = document.getElementById('mainInterface');
    const selectMessage = document.getElementById('selectLocationMessage');
    const locationInfo = document.getElementById('selectedLocationInfo');
    const locationBadge = document.getElementById('locationBadge');
    const locationNameHeader = document.getElementById('locationNameHeader');
    const locationNameDealers = document.getElementById('locationNameDealers');
    
    if (locationId) {
        const location = locations.find(l => l.id === locationId);
        if (location) {
            // Показване на основния интерфейс
            if (mainInterface) mainInterface.style.display = 'block';
            if (selectMessage) selectMessage.style.display = 'none';
            
            // Показване на badge с избрания обект
            if (locationInfo) locationInfo.style.display = 'block';
            if (locationBadge) {
                const typeIcon = location.type === 'office' ? '🏢' : location.type === 'warehouse' ? '📦' : '🏪';
                locationBadge.textContent = `${typeIcon} ${location.name} — ${location.city}`;
            }
            
            // Обновяване на заглавията
            const displayName = `${location.name} (${location.city})`;
            if (locationNameHeader) locationNameHeader.textContent = displayName;
            if (locationNameDealers) locationNameDealers.textContent = displayName;
            
            // Рендериране на дилърите за този обект
            const locationDealers = getDealersByLocation(dealers, locationId);
            UI.renderDealersForLocation(locationDealers, handleRemoveDealer);
            
            // Скриване на управлението на обекти
            const manageSection = document.getElementById('manageLocationsSection');
            if (manageSection) manageSection.style.display = 'none';
            isManageLocationsVisible = false;
            
            // Скриване на резултатите
            UI.hideResults();
            results = [];
            
            console.log(`Избран обект: ${location.name} (${location.city})`);
        }
    } else {
        // Скриване на основния интерфейс
        if (mainInterface) mainInterface.style.display = 'none';
        if (selectMessage) selectMessage.style.display = 'block';
        if (locationInfo) locationInfo.style.display = 'none';
        
        selectedLocationId = null;
    }
}

function toggleManageLocations(): void {
    const manageSection = document.getElementById('manageLocationsSection');
    const btn = document.getElementById('btnManageLocations');
    
    isManageLocationsVisible = !isManageLocationsVisible;
    
    if (manageSection) {
        manageSection.style.display = isManageLocationsVisible ? 'block' : 'none';
    }
    
    if (btn) {
        btn.textContent = isManageLocationsVisible ? '✕ Затвори' : '⚙️ Управление';
    }
}

// ==================== LOCATION HANDLERS ====================

function handleAddLocation(): void {
    const data = UI.getNewLocationData();
    
    if (!data) {
        return;
    }
    
    locations = addLocation(locations, data.name, data.city, data.address, data.type);
    UI.renderLocations(locations, handleRemoveLocation);
    populateLocationSelector();
    UI.clearNewLocationForm();
    
    console.log(`Добавен обект: ${data.name}`);
}

function handleRemoveLocation(id: number): void {
    // Проверка дали има дилъри в този обект
    const locationDealers = getDealersByLocation(dealers, id);
    if (locationDealers.length > 0) {
        if (!confirm(`Този обект има ${locationDealers.length} дилър(а). Изтриването ще премахне и дилърите. Продължаваш ли?`)) {
            return;
        }
        // Изтриване на дилърите от този обект
        dealers = dealers.filter(d => d.locationId !== id);
        saveDealers(dealers);
    }
    
    locations = removeLocation(locations, id);
    UI.renderLocations(locations, handleRemoveLocation);
    populateLocationSelector();
    
    // Ако изтрития обект е текущо избраният, нулираме избора
    if (selectedLocationId === id) {
        selectedLocationId = null;
        const selector = document.getElementById('locationSelector') as HTMLSelectElement;
        if (selector) selector.value = '';
        
        const mainInterface = document.getElementById('mainInterface');
        const selectMessage = document.getElementById('selectLocationMessage');
        const locationInfo = document.getElementById('selectedLocationInfo');
        
        if (mainInterface) mainInterface.style.display = 'none';
        if (selectMessage) selectMessage.style.display = 'block';
        if (locationInfo) locationInfo.style.display = 'none';
    }
    
    console.log(`Изтрит обект с ID: ${id}`);
}

// ==================== DEALER HANDLERS ====================

function handleAddDealer(): void {
    if (!selectedLocationId) {
        alert('Моля, първо избери обект!');
        return;
    }
    
    const data = UI.getNewDealerDataSimple();
    
    if (!data) {
        return;
    }
    
    dealers = addDealer(dealers, data.name, selectedLocationId, data.coefGeneral, data.coefPersonal);
    
    // Рендериране само на дилърите за текущия обект
    const locationDealers = getDealersByLocation(dealers, selectedLocationId);
    UI.renderDealersForLocation(locationDealers, handleRemoveDealer);
    UI.clearNewDealerForm();
    UI.hideResults();
    results = [];
    
    console.log(`Добавен дилър: ${data.name}`);
}

function handleRemoveDealer(id: number): void {
    dealers = removeDealer(dealers, id);
    
    if (selectedLocationId) {
        const locationDealers = getDealersByLocation(dealers, selectedLocationId);
        UI.renderDealersForLocation(locationDealers, handleRemoveDealer);
    }
    
    UI.hideResults();
    results = [];
    
    console.log(`Изтрит дилър с ID: ${id}`);
}

// ==================== CALCULATION HANDLERS ====================

function handleCalculate(): void {
    if (!selectedLocationId) {
        alert('Моля, първо избери обект!');
        return;
    }
    
    const globalTurnover = UI.getGlobalTurnover();
    const target = UI.getTarget();
    const dealerCount = UI.getDealerCount();
    const overdueDebts = UI.getOverdueDebts();
    const month = UI.getMonth();
    const year = UI.getYear();
    
    if (globalTurnover === null || year === null) {
        return;
    }
    
    const locationDealers = getDealersByLocation(dealers, selectedLocationId);
    
    if (locationDealers.length === 0) {
        alert('Няма добавени дилъри за този обект!');
        return;
    }
    
    const location = locations.find(l => l.id === selectedLocationId);
    const monthlyData = UI.getMonthlyData(locationDealers);
    results = calculateForAllDealers(
        locationDealers, 
        monthlyData, 
        globalTurnover, 
        target, 
        month, 
        year, 
        location ? [location] : [],
        dealerCount,
        overdueDebts
    );
    
    // Показване на статус за таргета
    UI.showTargetStatus(globalTurnover, target);
    
    UI.renderResultsSimple(results);
    
    // Показване на alerts
    showAlerts();
    
    console.log('Изчислението е завършено:', results);
}

function handleClear(): void {
    if (!selectedLocationId) return;
    
    if (confirm('Сигурен ли си, че искаш да изчистиш всички въведени данни?')) {
        const locationDealers = getDealersByLocation(dealers, selectedLocationId);
        UI.clearAllMonthlyInputs(locationDealers);
        UI.hideResults();
        results = [];
        
        console.log('Данните са изчистени');
    }
}

// ==================== EXPORT HANDLER ====================

function handleExport(): void {
    if (results.length === 0) {
        alert('Първо изчисли заплатите!');
        return;
    }
    
    // Подготовка на данните за Excel
    const excelData: ExcelRow[] = results.map(r => ({
        'Месец': r.month,
        'Година': r.year,
        'Обект': r.locationName,
        'Име': r.name,
        'Основна заплата': r.salary,
        'Общ оборот': r.globalTurnover,
        'Собствен оборот': r.personalTurnover,
        'Коеф. общ': r.coefGeneral,
        'Коеф. собствен': r.coefPersonal,
        'Ваучери': r.vouchers,
        'Бонус таргет': r.targetBonus,
        'Удръжка просрочени': r.overdueDeduction,
        'Бруто': r.bruto,
        'Бонус': r.bonus
    }));
    
    // Създаване на workbook
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(excelData);
    
    // Настройка на ширините на колоните
    ws['!cols'] = [
        { wch: 12 },  // Месец
        { wch: 8 },   // Година
        { wch: 30 },  // Обект
        { wch: 20 },  // Име
        { wch: 15 },  // Основна заплата
        { wch: 15 },  // Общ оборот
        { wch: 15 },  // Собствен оборот
        { wch: 12 },  // Коеф. общ
        { wch: 14 },  // Коеф. собствен
        { wch: 12 },  // Ваучери
        { wch: 12 },  // Бонус таргет
        { wch: 18 },  // Удръжка просрочени
        { wch: 12 },  // Бруто
        { wch: 12 }   // Бонус
    ];
    
    XLSX.utils.book_append_sheet(wb, ws, 'Заплати');
    
    // Генериране на име на файла с обект, месец и година
    const location = locations.find(l => l.id === selectedLocationId);
    const locationName = location ? `${location.city}` : 'AutoGrand';
    const month = results[0].month;
    const year = results[0].year;
    const fileName = `AutoGrand_${locationName}_${month}_${year}.xlsx`;
    
    // Сваляне на файла
    XLSX.writeFile(wb, fileName);
    
    console.log(`Експортиран файл: ${fileName}`);
}

// ==================== EXCEL UPLOAD HANDLERS ====================

function handleExcelUpload(e: Event): void {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    const statusDiv = document.getElementById('uploadStatus');
    
    if (!file) return;
    
    if (!selectedLocationId) {
        alert('Моля, първо избери обект!');
        input.value = '';
        return;
    }
    
    const locationDealers = getDealersByLocation(dealers, selectedLocationId);
    
    if (locationDealers.length === 0) {
        alert('Няма добавени дилъри за този обект! Първо добави дилъри.');
        input.value = '';
        return;
    }
    
    const reader = new FileReader();
    
    reader.onload = (event) => {
        try {
            const data = new Uint8Array(event.target?.result as ArrayBuffer);
            const workbook = XLSX.read(data, { type: 'array' });
            
            // Вземане на първия лист
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            
            // Конвертиране към JSON
            const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[];
            
            if (jsonData.length === 0) {
                showUploadStatus('❌ Файлът е празен!', 'error');
                return;
            }
            
            // Обработка на данните
            const result = processExcelData(jsonData, locationDealers);
            
            if (result.success) {
                showUploadStatus(`✅ Успешно заредени данни за ${result.matched} дилър(а)!${result.notFound.length > 0 ? `<br>⚠️ Не са намерени: ${result.notFound.join(', ')}` : ''}`, 'success');
                
                // Попълване на общия оборот (от първия ред)
                if (result.globalTurnover) {
                    const globalInput = document.getElementById('globalTurnover') as HTMLInputElement;
                    if (globalInput) {
                        globalInput.value = result.globalTurnover.toString();
                    }
                }
                
                // Попълване на просрочени задължения (от първия ред)
                if (result.overdueDebts) {
                    const overdueInput = document.getElementById('overdueDebts') as HTMLInputElement;
                    if (overdueInput) {
                        overdueInput.value = result.overdueDebts.toString();
                    }
                }
            } else {
                showUploadStatus(`❌ ${result.error}`, 'error');
            }
            
        } catch (error) {
            console.error('Грешка при четене на файла:', error);
            showUploadStatus('❌ Грешка при четене на файла!', 'error');
        }
        
        // Нулиране на input-а
        input.value = '';
    };
    
    reader.readAsArrayBuffer(file);
}

function processExcelData(data: any[], locationDealers: Dealer[]): { 
    success: boolean; 
    matched: number; 
    notFound: string[]; 
    globalTurnover?: number;
    overdueDebts?: number;
    error?: string;
} {
    const notFound: string[] = [];
    let matched = 0;
    let globalTurnover: number | undefined;
    let overdueDebts: number | undefined;
    
    // Търсене на колоните (поддържа различни имена)
    const firstRow = data[0];
    const keys = Object.keys(firstRow);
    
    // Намиране на колоната за име
    const nameKey = keys.find(k => 
        k.toLowerCase().includes('име') || 
        k.toLowerCase().includes('name') ||
        k.toLowerCase().includes('дилър') ||
        k.toLowerCase().includes('dealer')
    );
    
    // Намиране на колоната за личен оборот
    const personalKey = keys.find(k => 
        k.toLowerCase().includes('личен') || 
        k.toLowerCase().includes('собствен') ||
        k.toLowerCase().includes('personal')
    );
    
    // Намиране на колоната за общ оборот
    const globalKey = keys.find(k => 
        k.toLowerCase().includes('общ') || 
        k.toLowerCase().includes('total') ||
        k.toLowerCase().includes('global')
    );
    
    // Намиране на колоната за просрочени задължения
    const overdueKey = keys.find(k => 
        k.toLowerCase().includes('просроч') || 
        k.toLowerCase().includes('задълж') ||
        k.toLowerCase().includes('overdue') ||
        k.toLowerCase().includes('debt')
    );
    
    if (!nameKey) {
        return { success: false, matched: 0, notFound: [], error: 'Не е намерена колона с имена! Използвай колона "Име".' };
    }
    
    if (!personalKey) {
        return { success: false, matched: 0, notFound: [], error: 'Не е намерена колона за личен оборот! Използвай колона "Личен оборот".' };
    }
    
    // Обработка на всеки ред
    for (const row of data) {
        const name = String(row[nameKey] || '').trim();
        const personalTurnover = parseFloat(row[personalKey]) || 0;
        
        if (globalKey && !globalTurnover) {
            globalTurnover = parseFloat(row[globalKey]) || undefined;
        }
        
        if (overdueKey && !overdueDebts) {
            overdueDebts = parseFloat(row[overdueKey]) || undefined;
        }
        
        if (!name) continue;
        
        // Търсене на дилъра по име (case-insensitive)
        const dealer = locationDealers.find(d => 
            d.name.toLowerCase().trim() === name.toLowerCase()
        );
        
        if (dealer) {
            // Попълване на полето за оборот
            const turnoverInput = document.getElementById(`turnover_${dealer.id}`) as HTMLInputElement;
            if (turnoverInput) {
                turnoverInput.value = personalTurnover.toString();
                matched++;
            }
        } else {
            notFound.push(name);
        }
    }
    
    return { success: true, matched, notFound, globalTurnover, overdueDebts };
}

function showUploadStatus(message: string, type: 'success' | 'error'): void {
    const statusDiv = document.getElementById('uploadStatus');
    if (statusDiv) {
        statusDiv.innerHTML = message;
        statusDiv.className = `upload-status ${type}`;
        statusDiv.style.display = 'block';
        
        // Скриване след 5 секунди
        setTimeout(() => {
            statusDiv.style.display = 'none';
        }, 5000);
    }
}

function handleDownloadTemplate(): void {
    if (!selectedLocationId) {
        alert('Моля, първо избери обект!');
        return;
    }
    
    const locationDealers = getDealersByLocation(dealers, selectedLocationId);
    const location = locations.find(l => l.id === selectedLocationId);
    
    // Създаване на шаблон с имената на дилърите
    const templateData = locationDealers.length > 0 
        ? locationDealers.map(d => ({
            'Име': d.name,
            'Личен оборот': '',
            'Общ оборот': '',
            'Просрочени': ''
        }))
        : [
            { 'Име': 'Пример Иванов', 'Личен оборот': 27582, 'Общ оборот': 122000, 'Просрочени': 5000 },
            { 'Име': 'Пример Петров', 'Личен оборот': 31200, 'Общ оборот': 122000, 'Просрочени': 5000 }
        ];
    
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(templateData);
    
    ws['!cols'] = [
        { wch: 25 },  // Име
        { wch: 15 },  // Личен оборот
        { wch: 15 },  // Общ оборот
        { wch: 15 }   // Просрочени
    ];
    
    XLSX.utils.book_append_sheet(wb, ws, 'Данни');
    
    const locationName = location ? location.city : 'Шаблон';
    XLSX.writeFile(wb, `AutoGrand_${locationName}_Шаблон.xlsx`);
    
    console.log('Шаблонът е свален');
}

// ==================== HISTORY HANDLERS ====================

function handleShowHistory(): void {
    const historySection = document.getElementById('historySection');
    
    if (!selectedLocationId) {
        alert('Моля, първо избери обект!');
        return;
    }
    
    if (historySection) {
        historySection.style.display = historySection.style.display === 'none' ? 'block' : 'none';
        
        if (historySection.style.display === 'block') {
            renderHistory();
            renderCharts();
            populateCompareSelectors();
            renderRanking();
        }
    }
}

function handleSaveHistory(): void {
    if (results.length === 0) {
        alert('Няма резултати за запазване!');
        return;
    }
    
    if (!selectedLocationId) return;
    
    const location = locations.find(l => l.id === selectedLocationId);
    const globalTurnover = UI.getGlobalTurnover() || 0;
    const target = UI.getTarget();
    const dealerCount = UI.getDealerCount();
    const overdueDebts = UI.getOverdueDebts();
    const month = UI.getMonth();
    const year = UI.getYear() || new Date().getFullYear();
    
    // Проверка дали вече има запис за този месец/година/обект
    const existingEntry = history.find(h => 
        h.locationId === selectedLocationId && 
        h.month === month && 
        h.year === year
    );
    
    if (existingEntry) {
        if (!confirm(`Вече има запис за ${month} ${year}. Искаш ли да го презапишеш?`)) {
            return;
        }
        // Изтриване на стария запис
        history = removeHistoryEntry(history, existingEntry.id);
    }
    
    history = addHistoryEntry(history, {
        locationId: selectedLocationId,
        locationName: location ? `${location.name} (${location.city})` : 'Неизвестен',
        month,
        year,
        globalTurnover,
        target,
        targetReached: target > 0 ? globalTurnover >= target : false,
        overdueDebts,
        dealerCount,
        results: [...results]
    });
    
    alert(`✅ Записът за ${month} ${year} е запазен в историята!`);
    console.log('Запазено в историята:', history);
}

function handleClearHistory(): void {
    if (!confirm('Сигурен ли си, че искаш да изтриеш цялата история?')) {
        return;
    }
    
    clearHistory();
    history = [];
    renderHistory();
    renderCharts();
    
    alert('Историята е изчистена!');
}

function renderHistory(): void {
    const historyList = document.getElementById('historyList');
    if (!historyList || !selectedLocationId) return;
    
    const locationHistory = getHistoryByLocation(history, selectedLocationId);
    
    if (locationHistory.length === 0) {
        historyList.innerHTML = '<p class="empty-state">Няма запазена история за този обект.</p>';
        return;
    }
    
    // Сортиране по дата (най-новите първи)
    locationHistory.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    
    historyList.innerHTML = locationHistory.map(entry => `
        <div class="history-card">
            <div class="history-header">
                <span class="history-period">${entry.month} ${entry.year}</span>
                <span class="history-date">${new Date(entry.date).toLocaleDateString('bg-BG')}</span>
            </div>
            <div class="history-stats">
                <div class="stat">
                    <span class="stat-label">Оборот:</span>
                    <span class="stat-value">${entry.globalTurnover.toFixed(2)} лв.</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Таргет:</span>
                    <span class="stat-value ${entry.targetReached ? 'bonus-positive' : 'bonus-negative'}">
                        ${entry.target > 0 ? (entry.targetReached ? '✅ Достигнат' : '❌ Не') : 'Не е зададен'}
                    </span>
                </div>
                <div class="stat">
                    <span class="stat-label">Дилъри:</span>
                    <span class="stat-value">${entry.results.length}</span>
                </div>
            </div>
            <button class="btn-danger btn-sm" onclick="window.deleteHistoryEntry(${entry.id})">🗑️</button>
        </div>
    `).join('');
    
    // Добавяне на глобална функция за изтриване
    (window as any).deleteHistoryEntry = (id: number) => {
        if (confirm('Изтрий този запис?')) {
            history = removeHistoryEntry(history, id);
            renderHistory();
            renderCharts();
        }
    };
}

// ==================== CHARTS ====================

function renderCharts(): void {
    if (!selectedLocationId) return;
    
    const locationHistory = getHistoryByLocation(history, selectedLocationId);
    
    if (locationHistory.length < 2) {
        const chartContainers = document.querySelectorAll('.chart-container');
        chartContainers.forEach(c => {
            (c as HTMLElement).innerHTML = '<p class="empty-state">Нужни са поне 2 записа за графика.</p>';
        });
        return;
    }
    
    // Сортиране по дата
    locationHistory.sort((a, b) => {
        if (a.year !== b.year) return a.year - b.year;
        const months = ['Януари', 'Февруари', 'Март', 'Април', 'Май', 'Юни', 'Юли', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември'];
        return months.indexOf(a.month) - months.indexOf(b.month);
    });
    
    const labels = locationHistory.map(h => `${h.month.substring(0, 3)} ${h.year}`);
    const turnoverData = locationHistory.map(h => h.globalTurnover);
    const targetData = locationHistory.map(h => h.target);
    const avgBonusData = locationHistory.map(h => {
        const totalBonus = h.results.reduce((sum, r) => sum + r.bonus, 0);
        return h.results.length > 0 ? totalBonus / h.results.length : 0;
    });
    
    // Унищожаване на стари графики
    if (turnoverChart) turnoverChart.destroy();
    if (bonusChart) bonusChart.destroy();
    
    // Възстановяване на canvas елементите
    const chartTab = document.getElementById('tab-charts');
    if (chartTab) {
        chartTab.innerHTML = `
            <div class="chart-container"><canvas id="turnoverChart"></canvas></div>
            <div class="chart-container"><canvas id="bonusChart"></canvas></div>
        `;
    }
    
    // Графика за оборот
    const turnoverCtx = document.getElementById('turnoverChart') as HTMLCanvasElement;
    if (turnoverCtx) {
        turnoverChart = new Chart(turnoverCtx, {
            type: 'line',
            data: {
                labels,
                datasets: [
                    {
                        label: 'Оборот',
                        data: turnoverData,
                        borderColor: '#00d9ff',
                        backgroundColor: 'rgba(0, 217, 255, 0.1)',
                        fill: true,
                        tension: 0.3
                    },
                    {
                        label: 'Таргет',
                        data: targetData,
                        borderColor: '#ffa502',
                        borderDash: [5, 5],
                        fill: false,
                        tension: 0.3
                    }
                ]
            },
            options: {
                responsive: true,
                plugins: {
                    title: { display: true, text: '📈 Оборот vs Таргет', color: '#fff' },
                    legend: { labels: { color: '#ccc' } }
                },
                scales: {
                    x: { ticks: { color: '#ccc' }, grid: { color: 'rgba(255,255,255,0.1)' } },
                    y: { ticks: { color: '#ccc' }, grid: { color: 'rgba(255,255,255,0.1)' } }
                }
            }
        });
    }
    
    // Графика за бонуси
    const bonusCtx = document.getElementById('bonusChart') as HTMLCanvasElement;
    if (bonusCtx) {
        bonusChart = new Chart(bonusCtx, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    label: 'Среден бонус',
                    data: avgBonusData,
                    backgroundColor: '#00ff88',
                    borderColor: '#00cc6a',
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    title: { display: true, text: '💰 Среден бонус на дилър', color: '#fff' },
                    legend: { labels: { color: '#ccc' } }
                },
                scales: {
                    x: { ticks: { color: '#ccc' }, grid: { color: 'rgba(255,255,255,0.1)' } },
                    y: { ticks: { color: '#ccc' }, grid: { color: 'rgba(255,255,255,0.1)' } }
                }
            }
        });
    }
}

// ==================== COMPARE ====================

function populateCompareSelectors(): void {
    if (!selectedLocationId) return;
    
    const locationHistory = getHistoryByLocation(history, selectedLocationId);
    const select1 = document.getElementById('compareMonth1') as HTMLSelectElement;
    const select2 = document.getElementById('compareMonth2') as HTMLSelectElement;
    
    if (!select1 || !select2) return;
    
    const options = locationHistory.map(h => 
        `<option value="${h.id}">${h.month} ${h.year}</option>`
    ).join('');
    
    select1.innerHTML = options || '<option>Няма записи</option>';
    select2.innerHTML = options || '<option>Няма записи</option>';
    
    // Избиране на последните два месеца ако има
    if (locationHistory.length >= 2) {
        select1.selectedIndex = 0;
        select2.selectedIndex = 1;
    }
}

function handleCompare(): void {
    const select1 = document.getElementById('compareMonth1') as HTMLSelectElement;
    const select2 = document.getElementById('compareMonth2') as HTMLSelectElement;
    const resultsDiv = document.getElementById('compareResults');
    
    if (!select1 || !select2 || !resultsDiv) return;
    
    const entry1 = history.find(h => h.id === parseInt(select1.value));
    const entry2 = history.find(h => h.id === parseInt(select2.value));
    
    if (!entry1 || !entry2) {
        resultsDiv.innerHTML = '<p class="empty-state">Избери два месеца за сравнение.</p>';
        return;
    }
    
    const turnoverDiff = entry2.globalTurnover - entry1.globalTurnover;
    const turnoverPercent = entry1.globalTurnover > 0 ? (turnoverDiff / entry1.globalTurnover * 100) : 0;
    
    const avgBonus1 = entry1.results.length > 0 ? entry1.results.reduce((s, r) => s + r.bonus, 0) / entry1.results.length : 0;
    const avgBonus2 = entry2.results.length > 0 ? entry2.results.reduce((s, r) => s + r.bonus, 0) / entry2.results.length : 0;
    const bonusDiff = avgBonus2 - avgBonus1;
    
    resultsDiv.innerHTML = `
        <div class="compare-results">
            <h4>📊 Сравнение: ${entry1.month} ${entry1.year} vs ${entry2.month} ${entry2.year}</h4>
            <div class="compare-grid">
                <div class="compare-item">
                    <span class="compare-label">Оборот:</span>
                    <span class="compare-value ${turnoverDiff >= 0 ? 'bonus-positive' : 'bonus-negative'}">
                        ${turnoverDiff >= 0 ? '↑' : '↓'} ${Math.abs(turnoverDiff).toFixed(2)} лв. (${turnoverPercent.toFixed(1)}%)
                    </span>
                </div>
                <div class="compare-item">
                    <span class="compare-label">Среден бонус:</span>
                    <span class="compare-value ${bonusDiff >= 0 ? 'bonus-positive' : 'bonus-negative'}">
                        ${bonusDiff >= 0 ? '↑' : '↓'} ${Math.abs(bonusDiff).toFixed(2)} лв.
                    </span>
                </div>
                <div class="compare-item">
                    <span class="compare-label">Таргет ${entry1.month}:</span>
                    <span class="compare-value">${entry1.targetReached ? '✅ Достигнат' : '❌ Не'}</span>
                </div>
                <div class="compare-item">
                    <span class="compare-label">Таргет ${entry2.month}:</span>
                    <span class="compare-value">${entry2.targetReached ? '✅ Достигнат' : '❌ Не'}</span>
                </div>
            </div>
        </div>
    `;
}

// ==================== RANKING ====================

function renderRanking(): void {
    const rankingList = document.getElementById('rankingList');
    if (!rankingList || !selectedLocationId) return;
    
    const locationHistory = getHistoryByLocation(history, selectedLocationId);
    
    if (locationHistory.length === 0) {
        rankingList.innerHTML = '<p class="empty-state">Няма данни за ранглиста.</p>';
        return;
    }
    
    // Събиране на всички резултати по дилъри
    const dealerStats: Map<string, { totalTurnover: number; totalBonus: number; months: number }> = new Map();
    
    locationHistory.forEach(entry => {
        entry.results.forEach(result => {
            const existing = dealerStats.get(result.name) || { totalTurnover: 0, totalBonus: 0, months: 0 };
            dealerStats.set(result.name, {
                totalTurnover: existing.totalTurnover + result.personalTurnover,
                totalBonus: existing.totalBonus + result.bonus,
                months: existing.months + 1
            });
        });
    });
    
    // Сортиране по общ оборот
    const sortedDealers = Array.from(dealerStats.entries())
        .sort((a, b) => b[1].totalTurnover - a[1].totalTurnover);
    
    rankingList.innerHTML = `
        <table class="results-table">
            <thead>
                <tr>
                    <th>#</th>
                    <th>Дилър</th>
                    <th>Общ оборот</th>
                    <th>Общ бонус</th>
                    <th>Месеци</th>
                </tr>
            </thead>
            <tbody>
                ${sortedDealers.map(([name, stats], index) => `
                    <tr>
                        <td>${index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : index + 1}</td>
                        <td>${name}</td>
                        <td class="number">${stats.totalTurnover.toFixed(2)} лв.</td>
                        <td class="number bonus-positive">${stats.totalBonus.toFixed(2)} лв.</td>
                        <td class="number">${stats.months}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

// ==================== TABS ====================

function handleTabClick(e: Event): void {
    const btn = e.target as HTMLButtonElement;
    const tabId = btn.dataset.tab;
    
    // Смяна на активния бутон
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    
    // Смяна на активния таб
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    const tabContent = document.getElementById(`tab-${tabId}`);
    if (tabContent) tabContent.classList.add('active');
}

// ==================== SIMULATOR ====================

function handleShowSimulator(): void {
    const simulatorSection = document.getElementById('simulatorSection');
    if (simulatorSection) {
        simulatorSection.style.display = 'block';
        simulatorSection.scrollIntoView({ behavior: 'smooth' });
    }
}

function handleCloseSimulator(): void {
    const simulatorSection = document.getElementById('simulatorSection');
    if (simulatorSection) {
        simulatorSection.style.display = 'none';
    }
}

function handleSimulate(): void {
    const targetBonusInput = document.getElementById('simTargetBonus') as HTMLInputElement;
    const currentTurnoverInput = document.getElementById('simCurrentTurnover') as HTMLInputElement;
    const resultDiv = document.getElementById('simulatorResult');
    
    if (!targetBonusInput || !currentTurnoverInput || !resultDiv) return;
    
    const targetBonus = parseFloat(targetBonusInput.value) || 0;
    const currentTurnover = parseFloat(currentTurnoverInput.value) || 0;
    
    if (targetBonus <= 0) {
        resultDiv.innerHTML = '<p class="empty-state">Въведи желан бонус!</p>';
        return;
    }
    
    // Опростена формула за демо
    // Приемаме среден коефициент 0.015 за личен оборот
    const avgCoef = 0.015;
    const neededTurnover = targetBonus / avgCoef;
    const difference = neededTurnover - currentTurnover;
    
    resultDiv.innerHTML = `
        <div class="simulator-result-content">
            <h4>🔮 Резултат от симулацията:</h4>
            <p>За бонус от <strong>${targetBonus.toFixed(2)} лв.</strong> ти трябва личен оборот от приблизително:</p>
            <p class="big-number">${neededTurnover.toFixed(2)} лв.</p>
            ${currentTurnover > 0 ? `
                <p>При текущ оборот от ${currentTurnover.toFixed(2)} лв., трябва да направиш още:</p>
                <p class="big-number ${difference <= 0 ? 'bonus-positive' : ''}">${difference <= 0 ? 'Вече си достигнал целта! 🎉' : `${difference.toFixed(2)} лв.`}</p>
            ` : ''}
            <p class="hint">* Изчислението е приблизително и зависи от коефициентите</p>
        </div>
    `;
}

// ==================== PDF ====================

function handlePrintPDF(): void {
    if (results.length === 0) {
        alert('Няма резултати за печат!');
        return;
    }
    
    const month = UI.getMonth();
    const year = UI.getYear();
    const location = locations.find(l => l.id === selectedLocationId);
    const locationName = location ? `${location.name} (${location.city})` : 'AutoGrand';
    
    // Създаване на съдържание за всеки дилър
    const content: any[] = [];
    
    results.forEach((result, index) => {
        if (index > 0) {
            content.push({ text: '', pageBreak: 'before' });
        }
        
        content.push(
            { text: 'AutoGrand', style: 'header', alignment: 'center' },
            { text: 'Фиш за заплата', style: 'subheader', alignment: 'center' },
            { text: `${month} ${year}`, alignment: 'center', margin: [0, 5, 0, 5] },
            { text: `Обект: ${locationName}`, alignment: 'center', margin: [0, 0, 0, 20] },
            { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1 }], margin: [0, 0, 0, 20] },
            { text: `Служител: ${result.name}`, style: 'name', margin: [0, 0, 0, 20] },
            {
                table: {
                    widths: ['*', 'auto'],
                    body: [
                        ['Основна заплата:', { text: `${result.salary.toFixed(2)} лв.`, alignment: 'right' }],
                        ['Личен оборот:', { text: `${result.personalTurnover.toFixed(2)} лв.`, alignment: 'right' }],
                        ['Ваучери за храна:', { text: `${result.vouchers.toFixed(2)} лв.`, alignment: 'right' }],
                        ['Бонус таргет:', { text: `${result.targetBonus.toFixed(2)} лв.`, alignment: 'right' }],
                        ['Удръжка просрочени:', { text: `-${result.overdueDeduction.toFixed(2)} лв.`, alignment: 'right' }]
                    ]
                },
                layout: 'noBorders',
                margin: [0, 0, 0, 10]
            },
            { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 2 }], margin: [0, 10, 0, 10] },
            {
                table: {
                    widths: ['*', 'auto'],
                    body: [
                        [{ text: 'БРУТО:', bold: true }, { text: `${result.bruto.toFixed(2)} лв.`, alignment: 'right', bold: true }],
                        [{ text: 'БОНУС:', bold: true, color: '#008000' }, { text: `${result.bonus.toFixed(2)} лв.`, alignment: 'right', bold: true, color: '#008000' }]
                    ]
                },
                layout: 'noBorders',
                margin: [0, 0, 0, 40]
            },
            {
                columns: [
                    { text: 'Подпис служител: ________________', width: '50%' },
                    { text: 'Дата: ________________', width: '50%', alignment: 'right' }
                ],
                margin: [0, 30, 0, 0]
            }
        );
    });
    
    const docDefinition = {
        content: content,
        styles: {
            header: {
                fontSize: 22,
                bold: true,
                margin: [0, 0, 0, 5]
            },
            subheader: {
                fontSize: 16,
                margin: [0, 0, 0, 5]
            },
            name: {
                fontSize: 14,
                bold: true
            }
        },
        defaultStyle: {
            font: 'Roboto'
        }
    };
    
    pdfMake.createPdf(docDefinition).download(`AutoGrand_Fishove_${month}_${year}.pdf`);
    console.log('PDF е генериран');
}

// ==================== ALERTS ====================

function showAlerts(): void {
    const alertsSection = document.getElementById('alertsSection');
    if (!alertsSection || results.length === 0) return;
    
    let alertsHtml = '';
    
    // Топ дилър
    const topDealer = results.reduce((prev, curr) => 
        curr.personalTurnover > prev.personalTurnover ? curr : prev
    );
    
    alertsHtml += `
        <div class="alert alert-success">
            🏆 <strong>Топ дилър:</strong> ${topDealer.name} с оборот ${topDealer.personalTurnover.toFixed(2)} лв.
        </div>
    `;
    
    // Предупреждения за нисък оборот (под 20000)
    const lowPerformers = results.filter(r => r.personalTurnover < 20000);
    if (lowPerformers.length > 0) {
        alertsHtml += `
            <div class="alert alert-warning">
                ⚠️ <strong>Нисък оборот:</strong> ${lowPerformers.map(r => r.name).join(', ')} (под 20 000 лв.)
            </div>
        `;
    }
    
    alertsSection.innerHTML = alertsHtml;
}

// Стартиране при зареждане на страницата
document.addEventListener('DOMContentLoaded', init);

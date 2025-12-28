// ==================== КОНСТАНТИ ====================
// Прогресивна стълбица за бонус
const BONUS_TIERS = [
    { from: 0, to: 40000, rate: 0 }, // 0% до 40к
    { from: 40000, to: 60000, rate: 0.02 }, // 2% от 40к до 60к
    { from: 60000, to: 80000, rate: 0.03 }, // 3% от 60к до 80к
    { from: 80000, to: Infinity, rate: 0.04 } // 4% над 80к
];
// Коефициент за изравняване на бонусите (50% от разликата над базата)
const EQUALIZATION_COEFFICIENT = 0.5;
// Процент удръжка от просрочени (5%)
const OVERDUE_DEDUCTION_RATE = 0.05;
// Бонус за всеки % над таргета
const TARGET_BONUS_PER_PERCENT = 5;
// ==================== ФУНКЦИИ ====================
// Изчисляване на бонус от личен оборот (прогресивна формула)
export function calculatePersonalBonus(personalTurnover) {
    let bonus = 0;
    for (const tier of BONUS_TIERS) {
        if (personalTurnover <= tier.from) {
            break;
        }
        const taxableInTier = Math.min(personalTurnover, tier.to) - tier.from;
        bonus += taxableInTier * tier.rate;
    }
    return Math.round(bonus * 100) / 100;
}
// Изчисляване на бонус таргет
// Ако таргетът е достигнат: 5 лв за всеки % над 100%
export function calculateTargetBonus(globalTurnover, target) {
    if (target <= 0)
        return 0;
    const percentage = (globalTurnover / target) * 100;
    if (percentage >= 100) {
        const aboveTarget = percentage - 100;
        const bonus = aboveTarget * TARGET_BONUS_PER_PERCENT;
        return Math.round(bonus * 100) / 100;
    }
    return 0;
}
// Изчисляване на удръжка от просрочени
// Формула: (Просрочени / Брой дилъри) × 5%
export function calculateOverdueDeduction(overdueDebts, dealerCount) {
    if (overdueDebts <= 0 || dealerCount <= 0)
        return 0;
    const sharePerDealer = overdueDebts / dealerCount;
    const deduction = sharePerDealer * OVERDUE_DEDUCTION_RATE;
    return Math.round(deduction * 100) / 100;
}
// Изчисляване за всички дилъри с изравняване на бонусите
export function calculateForAllDealers(dealers, monthlyDataMap, globalTurnover, target, month, year, locations, dealerCount = 0, overdueDebts = 0) {
    const targetBonus = calculateTargetBonus(globalTurnover, target);
    const actualDealerCount = dealerCount > 0 ? dealerCount : dealers.length;
    const overdueDeduction = calculateOverdueDeduction(overdueDebts, actualDealerCount);
    // Стъпка 1: Изчисляване на базовите бонуси за всички дилъри
    const dealerBonuses = [];
    for (const dealer of dealers) {
        const monthlyData = monthlyDataMap.get(dealer.id);
        if (monthlyData) {
            // Прогресивна формула: бонус от личен оборот + бонус таргет
            const personalBonus = calculatePersonalBonus(monthlyData.personalTurnover);
            const baseBonus = personalBonus + targetBonus;
            dealerBonuses.push({ dealer, monthlyData, baseBonus });
        }
    }
    // Стъпка 2: Намиране на минималния бонус (базата за изравняване)
    const minBonus = dealerBonuses.length > 0
        ? Math.min(...dealerBonuses.map(d => d.baseBonus))
        : 0;
    // Стъпка 3: Изчисляване на изравнените бонуси
    const results = [];
    for (const { dealer, monthlyData, baseBonus } of dealerBonuses) {
        // Изравнен бонус = База + (Личен бонус - База) × коефициент
        const adjustedBonus = minBonus + (baseBonus - minBonus) * EQUALIZATION_COEFFICIENT;
        const adjustedBonusRounded = Math.round(adjustedBonus * 100) / 100;
        // Финален бонус = Изравнен бонус - Удръжка просрочени
        const finalBonus = Math.max(0, adjustedBonusRounded - overdueDeduction);
        const finalBonusRounded = Math.round(finalBonus * 100) / 100;
        // Бруто = Заплата + Ваучери + Финален бонус
        const bruto = monthlyData.salary + monthlyData.vouchers + finalBonusRounded;
        const brutoRounded = Math.round(bruto * 100) / 100;
        // Намиране на името на обекта
        const location = locations.find(l => l.id === dealer.locationId);
        const locationName = location ? `${location.name} (${location.city})` : 'Неизвестен';
        results.push({
            name: dealer.name,
            locationName,
            month,
            year,
            salary: monthlyData.salary,
            globalTurnover,
            personalTurnover: monthlyData.personalTurnover,
            coefGeneral: dealer.coefGeneral,
            coefPersonal: dealer.coefPersonal,
            vouchers: monthlyData.vouchers,
            targetBonus,
            overdueDeduction,
            adjustedBonus: adjustedBonusRounded,
            bruto: brutoRounded,
            bonus: finalBonusRounded
        });
    }
    // Сортиране по име
    results.sort((a, b) => a.name.localeCompare(b.name));
    return results;
}
//# sourceMappingURL=calculator.js.map
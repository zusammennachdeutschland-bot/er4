type Line = { key: string; amount: number };
type Payment = { paid: boolean; amount?: number; lessonKeys?: string[] };

/** نصيب المجموعة من الشهر: الحصص اللي على الكارت لوحدها، والحصص اللي دفعة المجموعة غطتها، والغامض بيتعلّم للمراجعة. */
export function groupCredit(unpaid: Line[], cards: Line[], payments: Payment[]) {
    const sum = (rows: Line[]) => rows.reduce((n, x) => n + x.amount, 0);
    const total = sum(unpaid), cardPaid = sum(cards), paid = payments.filter((x) => x.paid);
    const result = (paidAmount = 0, paymentReview = false) => ({ total, cardPaid, paidAmount, paymentReview });
    if (!paid.length) return result();
    if (paid.length !== 1) return result(0, true);
    const credit = paid[0];
    if (Array.isArray(credit.lessonKeys)) {
        const ids = new Set(credit.lessonKeys), all = [...unpaid, ...cards], linked = all.filter((x) => ids.has(x.key));
        if (ids.size !== credit.lessonKeys.length || linked.length !== ids.size || sum(linked) !== credit.amount) return result(0, true);
        return result(sum(unpaid.filter((x) => ids.has(x.key))));
    }
    if (cardPaid > 0 && credit.amount !== 0) return result(0, true);
    return result(Math.max(0, Math.min(credit.amount ?? total, total)));
}

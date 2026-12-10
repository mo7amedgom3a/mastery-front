"use client";

/** The assistant saved a new version while the expert had unsaved edits: load it or keep editing. */
export function IncomingDraftNotice({ onLoad, onKeep }: { onLoad: () => void; onKeep: () => void }) {
  return (
    <div className="ma-alert ma-alert--info flex flex-wrap items-center gap-3" role="status">
      <p className="ma-alert__text flex-1">حفظ المساعد نسخة جديدة من هذه المسودة، ولديك تعديلات لم تحفظ. حمّل نسخته أو تابع بتعديلاتك (الحفظ يستبدل نسخته).</p>
      <div className="flex gap-2">
        <button type="button" onClick={onLoad} className="ma-btn ma-btn--primary ma-btn--sm">تحميل نسخة المساعد</button>
        <button type="button" onClick={onKeep} className="ma-btn ma-btn--secondary ma-btn--sm">إبقاء تعديلاتي</button>
      </div>
    </div>
  );
}

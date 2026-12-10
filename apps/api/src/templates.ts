import type { MilestoneKey, Priority, ProjectKind, Role, TaskLabel } from '@vizo/shared';

/** [en, ar, milestone, assignee, priority, labels, visibleToClient] */
type Row = [string, string, MilestoneKey, Role, Priority, TaskLabel[], boolean?];

/** Starter task list created with every new project (editable afterwards). `false` = internal, never shown to the client. */
export const TEMPLATES: Record<ProjectKind, Row[]> = {
  website: [
    ['Kick-off call and goals', 'مكالمة الانطلاق وتحديد الأهداف', 'brief', 'omar', 'high', ['content']],
    ['Send your logo and brand assets', 'أرسل الشعار وملفات الهوية', 'brief', 'client', 'high', ['content']],
    ['Sitemap and page list', 'خريطة الموقع وقائمة الصفحات', 'discovery', 'omar', 'medium', ['dev']],
    ['Send text and photos for each page', 'أرسل النصوص والصور لكل صفحة', 'discovery', 'client', 'medium', ['content']],
    ['Homepage design', 'تصميم الصفحة الرئيسية', 'design', 'omar', 'high', ['design']],
    ['Inner pages design', 'تصميم الصفحات الداخلية', 'design', 'omar', 'medium', ['design']],
    ['Build and connect the pages', 'بناء الصفحات وربطها', 'build', 'omar', 'medium', ['dev']],
    ['Mobile and speed check', 'فحص الجوال والسرعة', 'review', 'omar', 'medium', ['dev']],
    ['Launch checklist and domain', 'قائمة الإطلاق والنطاق', 'delivered', 'omar', 'medium', ['dev']],
    ['Send deposit invoice', 'إرسال فاتورة الدفعة المقدمة', 'brief', 'omar', 'low', [], false],
  ],
  video: [
    ['Kick-off call and goals', 'مكالمة الانطلاق وتحديد الأهداف', 'brief', 'omar', 'high', ['content']],
    ['Send reference videos you like', 'أرسل فيديوهات مرجعية أعجبتك', 'brief', 'client', 'medium', ['content']],
    ['Script draft', 'مسودة السيناريو', 'design', 'omar', 'high', ['video', 'content']],
    ['Approve the script', 'اعتماد السيناريو', 'design', 'client', 'high', ['video']],
    ['Storyboard', 'اللوحة القصصية', 'design', 'omar', 'medium', ['video', 'design']],
    ['Production and first cut', 'الإنتاج والمونتاج الأول', 'build', 'omar', 'high', ['video']],
    ['Voice-over and music', 'التعليق الصوتي والموسيقى', 'build', 'omar', 'medium', ['video']],
    ['Final export in all formats', 'التصدير النهائي بجميع الصيغ', 'delivered', 'omar', 'medium', ['video']],
    ['Send deposit invoice', 'إرسال فاتورة الدفعة المقدمة', 'brief', 'omar', 'low', [], false],
  ],
  presentation: [
    ['Kick-off call and goals', 'مكالمة الانطلاق وتحديد الأهداف', 'brief', 'omar', 'high', ['content']],
    ['Send your content and key numbers', 'أرسل المحتوى وأهم الأرقام', 'brief', 'client', 'high', ['content']],
    ['Story outline and slide list', 'مخطط القصة وقائمة الشرائح', 'discovery', 'omar', 'medium', ['content']],
    ['Slide design (first 3 slides)', 'تصميم الشرائح (أول ٣ شرائح)', 'design', 'omar', 'high', ['design']],
    ['Full deck build', 'بناء العرض كاملًا', 'build', 'omar', 'medium', ['design']],
    ['Review round', 'جولة المراجعة', 'review', 'client', 'medium', ['revision']],
    ['Final files (PPTX and PDF)', 'الملفات النهائية (PPTX وPDF)', 'delivered', 'omar', 'medium', ['design']],
    ['Send deposit invoice', 'إرسال فاتورة الدفعة المقدمة', 'brief', 'omar', 'low', [], false],
  ],
};

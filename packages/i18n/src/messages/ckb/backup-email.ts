/** Emails to the owners when the database backups stop working. Plain text. */
export const backupEmail = {
  backupEmail: {
    problem: {
      subject: 'کێشەی پاشەکەوت لە Uplink',
      next: 'تکایە ئەم نامەیە بۆ ئەو کەسە بنێرە کە سێرڤەرەکە بەڕێوە دەبات. هەتا چارەسەر نەکرێت، ڕۆژی جارێک بیرت دەخەینەوە.',
    },
    recovered: {
      subject: 'پاشەکەوتەکانی Uplink دیسان کار دەکەن',
      body: 'کێشەی پاشەکەوت چارەسەر بوو. پێویست بە هیچ ناکات.',
    },
    problems: {
      failed: 'دوایین پاشەکەوت سەرکەوتوو نەبوو.',
      late: 'زیاتر لە 26 کاتژمێرە هیچ پاشەکەوتێکی سەرکەوتوو نییە.',
      changesNotSaved: 'گۆڕانکارییە نوێیەکانی داتابەیس لە شوێنی پاشەکەوت هەڵناگیرێن.',
    },
    lastGood: 'دوایین پاشەکەوتی سەرکەوتوو: {{time}}',
    neverGood: 'هێشتا هیچ پاشەکەوتێکی سەرکەوتوو نییە.',
    server: 'سێرڤەر: {{server}}',
  },
} as const;

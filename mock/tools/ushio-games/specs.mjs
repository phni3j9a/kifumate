/* What each sample game should look like: who played, how it ended, and how both sides set up.
   Plans are written from the side of the player who follows them (sente's squares); gote's are turned round. */
export const PLANS = {
  shiken: '7g7f 6g6f 2h6h 5i4h 4h3h 7i7h 3h2h 8h7g 3i3h 6i5h 7h6g 1g1f 9g9f',
  shikenHigh: '7g7f 6g6f 2h6h 5i4h 4h3h 7i7h 3h2h 8h7g 3i3h 6i5h 7h6g 1g1f 4g4f 5h4g 3g3f 2i3g',
  shikenCrown: '7g7f 6g6f 2h6h 5i4h 4h3h 7i7h 3h2h 8h7g 3i3h 6i5h 7h6g 1g1f 4g4f 5h4g 3g3f 2i3g 2g2f 3h2g 4i3h',
  sanken: '7g7f 6g6f 2h7h 5i4h 4h3h 7i6h 3h2h 8h7g 3i3h 6i5h 6h6g 1g1f 4g4f 5h4g 3g3f 2i3g',
  naka: '7g7f 5g5f 2h5h 5i4h 4h3h 3h2h 3i3h 7i6h 6h5g 8h7g 1g1f 6g6f 6i7h',
  kyusen: '7g7f 2g2f 3i4h 5i6h 6h7h 5g5f 4i5h 2f2e 9g9f 7i6h 6h5g 3g3f 5g4f',
  elmo: '7g7f 2g2f 3i4h 5i6h 6h7h 5g5f 4i5h 2f2e 7i6h 6i7i 3g3f 4h3g 3g4f 9g9f',
  bogin: '7g7f 2g2f 3i4h 5i6h 6h7h 5g5f 4i5h 2f2e 9g9f 3g3f 4h3g 3g2f',
  anaguma: '7g7f 2g2f 3i4h 5i6h 5g5f 6h7h 4i5h 8h7g 4h5g 7h8h 9i9h 8h9i 7i8h 6i7i 5h6h 6h7h 2f2e 3g3f',
  hidari: '7g7f 2g2f 3i4h 5i6h 5g5f 6h7h 4i5h 8h7g 7h8h 7i7h 9g9f 4h5g 2f2e 3g3f 6g6f',
  funa: '7g7f 2g2f 4i5h 5i6h 6h7h 3i4h 2f2e 5g5f 9g9f',
  yagura: '7g7f 7i6h 6g6f 5g5f 3i4h 4i5h 6i7h 5i6i 5h6g 6h7g 8h7i 3g3f 7i6h 6i7i 7i8h 2g2f 4g4f 4h3g 2f2e',
  yaguraG: '2g2f 7g7f 7i6h 5g5f 3i4h 4i5h 6i7h 5i6i 6g6f 5h6g 6h7g 8h7i 7i6h 6i7i 7i8h 3g3f 4h3g 2f2e',
  gangi: '7g7f 6g6f 2g2f 7i6h 6h6g 3i4h 5g5f 4h5g 6i7h 4i5h 5i6i 3g3f 2i3g 1g1f 4g4f',
  migi4: '7g7f 4g4f 3i4h 4h4g 4g5f 2h4h 3g3f 5i6h 6h7h 4i5h 2i3g 9g9f',
  nakazu: '3i4h 4i3h 5i5h 3g3f 2i3g 7g7f 1g1f',
  kakuA: '',
};
const KAKU_KOSHI = '7g7f 8c8d 2g2f 8d8e 8h7g 3c3d 7i8h 4a3b 6i7h 2b7g+ 8h7g 3a4b 3i3h 7a7b 9g9f 9c9d 4g4f 6c6d 3h4g 7b6c 4g5f 6c5d 1g1f 1c1d 5i6h 4b3c 3g3f 5a4b 4i5h 4b3a 6h7i 6a5b 2i3g 7c7d';
const KAKU_HAYA = '7g7f 8c8d 2g2f 8d8e 8h7g 3c3d 7i8h 4a3b 6i7h 2b7g+ 8h7g 3a2b 3i3h 7a7b 3g3f 6c6d 3h3g 7b6c 3g4f 2b3c 2f2e 6c5d 5i6h 5a4b 9g9f 9c9d 6h7i 4b3a';
const AI = '2g2f 8c8d 2f2e 8d8e 6i7h 4a3b 2e2d 2c2d 2h2d P*2c 2d2h 7a7b 3i4h 8e8f 8g8f 8b8f P*8g 8f8b';
const YOKO = '7g7f 3c3d 2g2f 8c8d 2f2e 8d8e 6i7h 4a3b 2e2d 2c2d 2h2d 8e8f 8g8f 8b8f 2d3d 2b3c 3d3f 3a2b P*8g 8f8d 3f2f 5a5b 5i5h 7a6b 3i4h 7c7d 4i3h 8a7c 3g3f';

/* side: the user's side (null = someone else's game). me/op: plan names. kind: how it was analysed in the demo data
   (std: the one analysis there is now, pre: a longer one from an older version of the app, none, import) */
export const SPECS = [
  ['kawasemi-1115', '2026-11-15', 'kawasemi', 's', 'w', 'std', 1, 'kyusen', 'shiken', '詰み', 'drama'],
  ['tsugumi-1114', '2026-11-14', 'tsugumi', 'g', 'l', 'none', 0, 'shikenHigh', 'kyusen', '投了', ''],
  ['mozu-1113', '2026-11-13', 'mozu', 'g', 'w', 'std', 0, 'shikenCrown', 'anaguma', '投了', 'drama'],
  ['sekirei-1112', '2026-11-12', 'sekirei', 's', 'l', 'std', 0, 'yagura', 'gangi', '投了', 'drama'],
  ['uguisu-1106', '2026-11-06', 'uguisu', 's', 'w', 'pre', 0, '', '', '投了', '', KAKU_KOSHI],
  ['mejiro-1103', '2026-11-03', 'mejiro', 'g', 'w', 'std', 0, 'shikenCrown', 'hidari', '投了', ''],
  ['kiji-1101', '2026-11-01', 'kiji/toki', null, 's', 'std', 0, 'yagura', 'yaguraG', '投了', ''],
  ['hibari-1030', '2026-10-30', 'hibari', 's', 'l', 'std', 0, '', '', '投了', '', YOKO],
  ['kakesu-1027', '2026-10-27', 'kakesu', 'g', 'l', 'std', 0, 'sanken', 'anaguma', '投了', ''],
  ['kawasemi-1024', '2026-10-24', 'kawasemi', 's', 'w', 'pre', 1, 'kyusen', 'shiken', '詰み', 'miss'],
  ['shijukara-1020', '2026-10-20', 'shijukara', 'g', 'w', 'std', 0, 'shikenHigh', 'bogin', '投了', ''],
  ['mozu-1017', '2026-10-17', 'mozu', 's', 'w', 'std', 0, 'yagura', 'yaguraG', '投了', ''],
  ['kibitaki-1015', '2026-10-15', 'kibitaki', 's', 'd', 'std', 0, '', '', '千日手', 'draw', KAKU_KOSHI],
  ['aosagi-1012', '2026-10-12', 'aosagi', 'g', 'l', 'std', 0, 'shiken', 'elmo', '投了', ''],
  ['kogera-1008', '2026-10-08', 'kogera', 's', 'l', 'std', 0, '', '', '投了', '', KAKU_HAYA],
  ['sekirei-1003', '2026-10-03', 'sekirei', 'g', 'w', 'std', 1, 'naka', 'funa', '詰み', ''],
  ['hiyodori-0928', '2026-09-28', 'hiyodori', 's', 'w', 'std', 0, 'kyusen', 'shiken', '投了', ''],
  ['tsugumi-0923', '2026-09-23', 'tsugumi', 'g', 'l', 'std', 0, 'shikenCrown', 'anaguma', '投了', ''],
  ['uguisu-0919', '2026-09-19', 'uguisu', 's', 'w', 'std', 0, 'yagura', 'migi4', '投了', ''],
  ['mejiro-0914', '2026-09-14', 'mejiro', 'g', 'w', 'std', 0, 'shiken', 'bogin', '投了', ''],
  ['hibari-0909', '2026-09-09', 'hibari', 's', 'l', 'std', 0, 'nakazu', 'nakazu', '詰み', '', AI],
  ['kibitaki-0905', '2026-09-05', 'kibitaki', 's', 'u', 'std', 0, 'bogin', 'shiken', '中断', 'cut'],
  ['kakesu-0902', '2026-09-02', 'kakesu', 'g', 'w', 'std', 0, 'shikenHigh', 'hidari', '投了', ''],
  ['shijukara-0827', '2026-08-27', 'shijukara', 's', 'w', 'std', 0, 'yagura', 'gangi', '投了', ''],
  ['aosagi-0821', '2026-08-21', 'aosagi', 'g', 'l', 'none', 0, 'free', 'free', '投了', ''],
  ['kogera-0815', '2026-08-15', 'kogera', 's', 'w', 'std', 0, 'bogin', 'shiken', '投了', ''],
  /* the record that is taken in through the import page */
  ['hiyodori-1116', '2026-11-16', 'hiyodori', 'g', 'l', 'import', 0, 'shikenHigh', 'kyusen', '詰み', 'drama'],
].map(([key, date, opp, side, res, kind, fav, me, op, end, mood, open]) => ({ key, date, opp, side, res, kind, fav, me, op, end, mood, open: open ? open.split(/\s+/) : [] }));

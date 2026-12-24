const paths={
 story:'M5 3h10l4 4v14H5z M14 3v5h5 M8.5 12h7m-7 4h5',
 edit:'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1z M14 6l4 4',
 expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
 shrink:'M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6',
 gem:'M2 9 7 3h10l5 6-10 12L2 9Zm0 0h20M9 3 7 9l5 12 5-12-2-6',
 ear:'M4 10a8 8 0 1 1 15 3l-5 7q-4 4-7-1M8 10a4 4 0 1 1 7 3L13 16M9 11q4 2 1 4',
 hand:'M6 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a6.5 6.5 0 0 1-12 4l-4-6q0-3 4 0Z',
 folder:'M3 19V5h7l2 3h9v11H3Zm1-8h16',save:'M4 3h13l4 4v14H3V3h1M8 3v6h8V3M7 21v-7h10v7',
 down:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',up:'M12 16V3M7 8l5-5 5 5M4 15v5h16v-5',
 undo:'M4 10h10a6 6 0 0 1 0 12h-2M9 5l-5 5 5 5',redo:'M20 10H10a6 6 0 0 0 0 12h2M15 5l5 5-5 5',
 reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',picture:'M3 4h18v16H3ZM3 16l5-5 5 5 3-3 5 5M15 8h.2v.2H15z',
 split:'M12 2v20M9 5H3v14h6M15 5h6v14h-6',pause:'M8 5v14M16 5v14',play:'M6 4v16l13-8Z',
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
 coat:'M9 3 3 6 1 12l5 1v8h12v-8l5-1-2-6-6-3q-3 6-6 0Z',close:'M5 5l14 14M19 5 5 19',plus:'M12 4v16M4 12h16',
 shape:'M5 10V8a7 6 0 0 1 14 0v2l1 1-1 4-1 .2-2 4L12 22l-4-3-2-4-1-.2-1-4Z M8 10h2m4 0h2m-6 7h4',
 eye:'M2 12q10-14 20 0-10 14-20 0ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 6Q12-1 21 6',
 lip:'M2 13Q8 7 10 9l2 1 2-1q2-2 8 4-10 13-20 0ZM3 13q9 2 18 0M10 4l2 1 2-1',
 hair:'M4 18Q1 12 5 7q4-6 9-4t6 13l-3 3q2-5-3-11-2 5-8 6v6M6 10q5-2 6-6m-2 16 3 2 2-2',
 skin:'M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Zm-4 12q0 4 4 5M18 4h4m-2-2v4',
 body:'M9 4a3 3 0 1 0 6 0 3 3 0 1 0-6 0ZM6 21l1-6-2-4-2 5V11q0-3 9-3t9 3v5l-2-5-2 4 1 6',
 left:'M15 5 8 12l7 7',right:'M9 5l7 7-7 7',check:'M5 12l5 5L20 6'
}
export const icon=k=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'

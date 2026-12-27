// The FAQ's questions, in page order. The list at the top of the page and each
// answer's heading both come from here. Answers are in
// src/components/FaqPage.astro, matched by id. An id is part of a public
// address (/faq/#ifc), so it never changes once published.

/** @type {{ title: string, questions: { id: string, q: string }[] }[]} */
export const faqSections = [
  {
    title: 'Why a new format?',
    questions: [
      { id: 'pdf', q: 'Why not just share a PDF or an image?' },
      { id: 'svg', q: 'Why not SVG?' },
      { id: 'dxf', q: 'Doesn’t DXF or DWG already do this?' },
      { id: 'gltf', q: 'What about glTF, or other 3D formats?' },
      { id: 'ifc', q: 'How is OFP different from IFC and BIM?' },
      { id: 'ifc-subset', q: 'Why not make OFP a simpler version of IFC?' },
      { id: 'other-formats', q: 'Aren’t there open floor plan formats already?' },
    ],
  },
  {
    title: 'About Open Floor Plan',
    questions: [
      { id: 'who', q: 'Who is behind OFP?' },
      { id: 'free', q: 'Is it free to use?' },
      { id: 'stable', q: 'Is it stable? Can I build on it now?' },
      { id: '3d', q: 'Does OFP do 3D?' },
      { id: 'extensions', q: 'What if my editor has features OFP doesn’t cover?' },
      { id: 'ai', q: 'Can AI create OFP files?' },
      { id: 'convert', q: 'How do I convert a plan to or from OFP?' },
      { id: 'editors', q: 'Can I load and save OFP files directly in my floor plan editor?' },
      { id: 'feedback', q: 'How can I give feedback or get involved?' },
    ],
  },
];

/** The question with this id; fails the build if there is none. */
export function question(id) {
  const found = faqSections.flatMap((s) => s.questions).find((x) => x.id === id);
  if (!found) throw new Error(`faq: no question with id "${id}"`);
  return found.q;
}

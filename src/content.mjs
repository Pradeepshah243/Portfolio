// The public starter content. Published CMS data is validated before rendering.
export const defaults = {
  profile: {
    name: "Pradeep Kumar Raut",
    role: "Founder & Front-End Developer",
    headline: "Building technology with purpose.",
    intro: "I'm a computer science engineer and technology entrepreneur from Janakpurdham, Nepal. I build responsive web applications, practical digital solutions and meaningful online experiences.",
    about: "I lead Solutions Path Technology Pvt. Ltd., combining software development, business operations and client collaboration. My work is rooted in curiosity, practical problem-solving and a commitment to building reliable technology.",
    location: "Janakpurdham, Nepal",
    company: "Solutions Path Technology Pvt. Ltd.",
    companyUrl: "https://solutionspathtechnology.com.np/",
    photo: "/images/profile/portrait.webp",
    email: "pradeepraut48801@gmail.com",
    phone: "+9779812148801",
    github: "https://github.com/Pradeepshah243",
    linkedin: "https://www.linkedin.com/in/pradeepraut",
    resume: "https://drive.google.com/file/d/1bIZvicKak1SKmuknECBOzXKpLgQMNitp/view?usp=sharing",
  },
  skills: [
    {title:"Frontend engineering",description:"React, TypeScript, JavaScript, HTML & CSS, responsive UI"},
    {title:"Applications & data",description:"Supabase, SQL, MySQL, REST APIs, Git & deployment"},
    {title:"Computer science",description:"C, C++, Python fundamentals, data structures & algorithms"},
    {title:"Business & leadership",description:"Project coordination, client communication and technology operations"},
    {title:"Areas of exploration",description:"AI automation, cybersecurity fundamentals and emerging web technologies"}
  ],
  projects: [
    {id:"mmf-2083-website",title:"Mahottari Musical Festival 2083 — Website",category:"Event & Media",status:"Public project",summary:"A public event platform for the festival, bringing announcements, event information and digital content together.",detail:"A responsive festival website with an admin CMS and event media integration. Built to help the event team maintain a clear public presence for audiences, partners and sponsors. Source code is available; the production URL has not been verified.",stack:"React, Supabase, Vite",repo:"https://github.com/Pradeepshah243/mahottari-musical-festival",demo:"",image:"",featured:true},
    {id:"mmf-management",title:"MMF Event Management System",category:"Application",status:"In development",summary:"An internal operations platform for organizing festival activity and event information.",detail:"A private event-management application developed alongside the festival website. It focuses on supporting the organizing team's administrative and operational workflows. Internal records and source code are intentionally not shared publicly.",stack:"React, Supabase, Vite",repo:"",demo:"",image:"",featured:true},
    {id:"personalvault",title:"PersonalVault",category:"Application",status:"In development",summary:"A private photo and video management platform with album-focused viewing and controlled sharing.",detail:"A personal media platform built around a modern web viewing experience, Supabase-backed access management and video playback. Access controls, external storage integration and sharing features are being developed and tested. Private media, installation details and source code are not published.",stack:"React, TypeScript, Supabase, Tailwind CSS, Video.js",repo:"",demo:"",image:"",featured:true},
    {id:"ceiling-calculator",title:"Professional Ceiling Calculator",category:"Application",status:"Prototype",summary:"A practical material-estimation tool for false ceiling installation and retail quotation workflows.",detail:"A calculator prototype intended for retailers and installers to estimate room dimensions, gypsum boards, ceiling tiles, PVC panels and related materials. The workflow is being developed to support multiple design and measurement options, automatic calculation and manual adjustments.",stack:"Web application, Material estimation, UI design",repo:"",demo:"",image:"",featured:true},
    {id:"ai-video-studio",title:"AI Video Automation Studio",category:"Automation",status:"Concept prototype",summary:"A proposed AI-assisted content production workspace for research, scripts, editing and publishing workflows.",detail:"A conceptual multi-agent workflow for Solutions Path Technology Pvt. Ltd. covering topic research, scriptwriting, voice, editing, captions and human-approved publishing. The system is currently at concept/prototyping stage; autonomous production and monetization are not claimed.",stack:"AI workflow design, Agent orchestration, UI prototype",repo:"",demo:"",image:"",featured:true},
    {id:"solutions-path",title:"Solutions Path Technology",category:"Business",status:"Live",summary:"A digital presence for a Nepal-based technology company, showcasing services and modern web solutions.",detail:"Built a responsive public website focused on the company's digital identity, service discovery and client enquiries. The project brings business operations and frontend development together.",stack:"React, TypeScript",repo:"https://github.com/Pradeepshah243/solutionspathtech",demo:"https://solutionspathtechnology.com.np/",image:"",featured:true},
    {id:"nrjph",title:"New Ram Janaki Paint House",category:"Business",status:"Project",summary:"A responsive business website for a paint and building materials retailer.",detail:"A web presence designed to communicate product and business information clearly to local customers.",stack:"React, TypeScript",repo:"https://github.com/Pradeepshah243/Nrjph",demo:"",image:"",featured:false},
    {id:"hotel",title:"Hotel Management System",category:"Application",status:"Project",summary:"A hotel management project for bookings and operational workflows.",detail:"Frontend work on a management application for common hotel operations. The source repository provides the available technical details.",stack:"JavaScript",repo:"https://github.com/Pradeepshah243/Hotel-Management-system",demo:"",image:"",featured:false},
    {id:"personal-portfolio",title:"Personal Portfolio",category:"Application",status:"Live",summary:"A fast, accessible personal brand platform with an extensible publishing architecture.",detail:"A professional portfolio combining engineering projects, career information and personal interests. This version prioritizes accessibility, performance and secure content administration.",stack:"JavaScript, HTML, CSS, Supabase",repo:"https://github.com/Pradeepshah243/Portfolio",demo:"https://www.rautpradeep.com.np/",image:"",featured:false},
    {id:"xyz",title:"XYZ Shoes Store",category:"Business",status:"Project",summary:"Responsive e-commerce website template for showcasing footwear.",detail:"A frontend internship project focused on product presentation, responsive layouts and a clear customer browsing experience.",stack:"HTML, CSS",repo:"https://github.com/Pradeepshah243/XYZShoesStores",demo:"",image:"",featured:false},
    {id:"billing",title:"Super Market Billing System",category:"Engineering",status:"Academic",summary:"A C++ application exploring supermarket billing and transaction workflows.",detail:"Academic project applying programming and problem-solving concepts to a practical billing use case.",stack:"C++",repo:"https://github.com/Pradeepshah243/Super-Market-Billing-System",demo:"",image:"",featured:false},
    {id:"parser",title:"CLR Parser Compiler Design",category:"Engineering",status:"Academic",summary:"An exploration of CLR parsing in compiler design.",detail:"Computer science coursework project implementing concepts from compiler design and parsing.",stack:"Compiler design, Parsing",repo:"https://github.com/Pradeepshah243/CLR-Parser-Compiler-Design",demo:"",image:"",featured:false},
    {id:"irrigation",title:"Smart Irrigation Using IoT",category:"Engineering",status:"Academic",summary:"Sensor-based irrigation automation using environmental readings.",detail:"An IoT project exploring how soil temperature and moisture measurements can support automated irrigation decisions.",stack:"IoT, Sensors",repo:"https://github.com/Pradeepshah243/Smart-Irrigation-Using-IOT",demo:"",image:"",featured:false},
    {id:"steganography",title:"Image Steganography",category:"Engineering",status:"Academic",summary:"A project exploring hiding information within digital images.",detail:"A security-related academic project exploring image-based information hiding and retrieval. It is not presented as a production security product.",stack:"Python, Information security",repo:"https://github.com/Pradeepshah243/Image-Steganography",demo:"",image:"",featured:false}
  ],
  experience:[
    {title:"Founder & Front-End Developer",organization:"Solutions Path Technology Pvt. Ltd.",period:"2023 – Present",description:"Lead operations, coordinate with clients and build modern, responsive web solutions.",url:"https://solutionspathtechnology.com.np/"},
    {title:"Front-End Developer (Part-time)",organization:"Nepfinity Technologies Pvt. Ltd.",period:"Dec 2025 – Present",description:"Develop responsive interfaces and collaborate on software projects.",url:"https://nepfinitytechnologies.com/"},
    {title:"Front-End Development Intern",organization:"Saral Digital Platform Pvt. Ltd.",period:"2022",description:"Contributed to a responsive shoe-store website and gained practical frontend experience.",url:""}
  ],
  education:[
    {title:"Bachelor of Engineering in Computer Science & Engineering",organization:"Nitte Meenakshi Institute of Technology · Bangalore, India",period:"2019 – 2023",description:"Computer science and engineering fundamentals.",url:""},
    {title:"Higher Secondary Education (+2)",organization:"Mithila Institute of Technology · Janakpur, Nepal",period:"2017 – 2019",description:"",url:""},
    {title:"Secondary Education",organization:"Einstein Public School · Janakpur, Nepal",period:"",description:"",url:""}
  ],
  certificates:[
    {title:"Ethical Hacking",organization:"NPTEL · IIT Kharagpur",period:"Apr 2022",description:"Course",url:"https://drive.google.com/file/d/1p8q29dZIxqqpcnLBUjXJTYIHeNQ8ATYC/view?usp=sharing"},
    {title:"Leadership & Team Effectiveness",organization:"NPTEL · IIT Roorkee",period:"Feb 2022",description:"Course",url:"https://drive.google.com/file/d/1p9BWON3RlpJLSLD-I5JkcZe162AXEccw/view?usp=sharing"},
    {title:"Overview of Geoprocessing using Python",organization:"Indian Space Research Organisation (ISRO)",period:"Feb 2022",description:"Participation",url:"https://drive.google.com/file/d/1p9rY4sqECnpgPwuj7yT3gb-4WtpssNaw/view?usp=sharing"},
    {title:"Network Security Monitoring",organization:"Nitte Meenakshi Institute of Technology",period:"Jan 2022",description:"Workshop",url:"https://drive.google.com/file/d/1pDuPflW6BAVReeAGU_uVflYSQPKMmwh0/view?usp=sharing"},
    {title:"Problem Solving and Ideation for IoT Applications",organization:"Nitte Meenakshi Institute of Technology",period:"Jan 2022",description:"Workshop",url:"https://drive.google.com/file/d/1pA-vdNQj_vVGiMBpVlKbjAfo6FFb0veR/view?usp=sharing"}
  ],
  notes:[
    {id:"responsive",title:"Design for real screens, not just mockups",category:"Development",summary:"A practical checklist for responsive interfaces that remain usable on small screens.",body:"Start with semantic HTML and content that fits a narrow viewport. Use flexible grids and relative sizes rather than fixed desktop widths. Test buttons, forms, navigation, long text and keyboard focus on small and large screens. Use optimized, correctly sized images and respect reduced-motion preferences.\n\nA responsive website should not merely look smaller: it should remain readable, navigable and useful on every device."},
    {id:"security",title:"Security belongs in the backend",category:"Engineering",summary:"Why login screens and hidden buttons are not substitutes for permission checks.",body:"Treat the browser as an untrusted environment. A server should verify the authenticated user and their permissions before changing any protected data. Never ship administrator passwords, private keys or privileged credentials to the browser.\n\nUse least privilege, validate input, and test that an unauthenticated or unauthorized user cannot create, modify or delete protected content. Keep credentials rotatable and collect only the data your application needs."},
    {id:"performance",title:"A faster web starts with less",category:"Development",summary:"Simple, measurable ways to keep websites lightweight and reliable.",body:"Start by measuring real performance. Serve images in appropriate sizes and modern formats, defer below-the-fold content, and avoid unnecessary JavaScript. Keep critical content available without waiting for external services.\n\nTest loading, error and empty states. Optimize for real network conditions and accessible interaction rather than chasing a single synthetic score."}
  ],
  socials:[
    {title:"GitHub",url:"https://github.com/Pradeepshah243"},
    {title:"LinkedIn",url:"https://www.linkedin.com/in/pradeepraut"},
    {title:"Instagram",url:"https://www.instagram.com/pradeepraut3650"},
    {title:"YouTube",url:"https://youtube.com/@pradeepshah243"},
    {title:"X",url:"https://x.com/pradeep09523626"},
    {title:"Facebook",url:"https://www.facebook.com/PradeepRaut3650"}
  ]
};

export const isSafeUrl=(URLValue,local=false)=>{
  if(typeof URLValue!=="string"||URLValue.length>5000)return false;
  if(local && /^\/images\/[a-zA-Z0-9_./-]+$/.test(URLValue) && !URLValue.includes(".."))return true;
  try{const u=new URL(URLValue);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}
};
export const safeUrl=(value,local=false)=>isSafeUrl(value,local)?value:"";
export const text=(value,max=1000)=>typeof value==="string"?value.trim().slice(0,max):"";
export const fields={
  profile:{name:"Name",role:"Role",headline:"Headline",intro:"Introduction",about:"About",location:"Location",company:"Company",companyUrl:"Company URL",photo:"Photo URL",email:"Email",phone:"Phone",github:"GitHub",linkedin:"LinkedIn",resume:"Resume URL"},
  skills:{title:"Title",description:"Skills"},
  projects:{id:"Slug",title:"Project title",category:"Category",status:"Status",summary:"Summary",detail:"Case study",stack:"Technologies (comma separated)",repo:"GitHub URL",demo:"Live demo URL",image:"Screenshot URL",featured:"Featured project"},
  experience:{title:"Role",organization:"Organization",period:"Period",description:"Description",url:"Organization URL"},
  education:{title:"Degree",organization:"Institution",period:"Period",description:"Description",url:"Institution URL"},
  certificates:{title:"Certificate",organization:"Issuer",period:"Issued",description:"Credential type",url:"Certificate URL"},
  notes:{id:"Slug",title:"Article title",category:"Category",summary:"Summary",body:"Article content"},
  socials:{title:"Label",url:"Social URL"}
};
const max={intro:1200,about:2000,detail:4000,body:18000,description:1800,summary:600};
const urls=new Set(["companyUrl","photo","github","linkedin","resume","repo","demo","image","url"]);
const sanitizeRecord=(v,schema)=>{
  let obj={};
  for(const k of Object.keys(schema)){
    if(k==="featured"){obj[k]=v?.[k]===true;continue;}
    obj[k]=text(v?.[k],urls.has(k)?5000:(max[k]||200));
    if(urls.has(k))obj[k]=safeUrl(obj[k],["image","photo"].includes(k));
    if(k==="id")obj[k]=obj[k].toLowerCase().replace(/[^a-z0-9-]/g,"-").replace(/-+/g,"-").slice(0,80);
  }
  return obj;
};
export function normalizeContent(input){
  if(!input||typeof input!=="object"||Array.isArray(input))return structuredClone(defaults);
  const out={profile:sanitizeRecord({...defaults.profile,...input.profile},fields.profile)};
  if(!out.profile.name)out.profile.name=defaults.profile.name;
  if(!out.profile.role)out.profile.role=defaults.profile.role;
  if(!out.profile.headline)out.profile.headline=defaults.profile.headline;
  if(!out.profile.photo)out.profile.photo=defaults.profile.photo;
  for(const section of Object.keys(fields).filter(k=>k!=="profile")){
    let inputList=Array.isArray(input[section])?input[section]:defaults[section];
    const ids=new Set();
    out[section]=inputList.slice(0,100).filter(v=>v&&typeof v==="object").map(v=>sanitizeRecord(v,fields[section])).filter(v=>{
      if(!v.title)return false;
      if("id" in v){v.id ||= v.title.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,80);if(!v.id||ids.has(v.id))return false;ids.add(v.id);}
      return true;
    });
  }
  return out;
}

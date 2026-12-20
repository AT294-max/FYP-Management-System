import type { Advisor, DemoUser, Student } from "@/types";

/**
 * Demo identities. Emails use the reserved `.demo` TLD so they can never be
 * mistaken for real credentials (agent.md §4.11). Mock auth is for
 * demonstration only and is not production security.
 */
export const demoUsers: DemoUser[] = [
  { id: "usr-admin", name: "Prof. Nadia Rahman", email: "admin@fypms.demo", role: "admin", title: "FYP Coordinator" },
  { id: "adv-1", name: "Dr. Sara Ahmed", email: "sara@fypms.demo", role: "advisor", title: "Associate Professor" },
  { id: "stu-1", name: "Ayesha Khan", email: "ayesha@fypms.demo", role: "student", title: "FA22-BCS-014" },
];

export const students: Student[] = [
  { id: "stu-1", regNo: "FA22-BCS-014", name: "Ayesha Khan", email: "ayesha@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: "grp-1", status: "active" },
  { id: "stu-2", regNo: "FA22-BCS-031", name: "Daniyal Raza", email: "daniyal@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: "grp-1", status: "active" },
  { id: "stu-3", regNo: "FA22-BCS-047", name: "Mahnoor Tariq", email: "mahnoor@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: "grp-1", status: "active" },
  { id: "stu-4", regNo: "FA22-BCS-008", name: "Hamza Sheikh", email: "hamza@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: "grp-2", status: "active" },
  { id: "stu-5", regNo: "FA22-BCS-052", name: "Zainab Malik", email: "zainab@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: "grp-2", status: "active" },
  { id: "stu-6", regNo: "FA22-BCS-039", name: "Usman Ghani", email: "usman@fypms.demo", program: "BS Software Engineering", semester: 8, sessionId: "ses-2", groupId: "grp-3", status: "active" },
  { id: "stu-7", regNo: "FA22-BCS-021", name: "Fatima Noor", email: "fatima@fypms.demo", program: "BS Software Engineering", semester: 8, sessionId: "ses-2", groupId: "grp-3", status: "active" },
  { id: "stu-8", regNo: "FA22-BCS-005", name: "Ali Raza", email: "ali@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: "grp-4", status: "active" },
  { id: "stu-9", regNo: "FA22-BCS-026", name: "Iqra Bano", email: "iqra@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: "grp-4", status: "active" },
  { id: "stu-10", regNo: "FA22-BCS-011", name: "Bilal Hussain", email: "bilal@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: null, status: "active" },
  { id: "stu-11", regNo: "FA22-BCS-044", name: "Sana Javed", email: "sana@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: null, status: "active" },
  { id: "stu-12", regNo: "FA22-BCS-049", name: "Talha Munir", email: "talha@fypms.demo", program: "BS Software Engineering", semester: 8, sessionId: "ses-2", groupId: null, status: "active" },
  { id: "stu-13", regNo: "FA22-BCS-024", name: "Hira Shah", email: "hira@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: "grp-5", status: "active" },
  { id: "stu-14", regNo: "FA22-BCS-036", name: "Saad Anwar", email: "saad@fypms.demo", program: "BS Computer Science", semester: 8, sessionId: "ses-2", groupId: "grp-5", status: "active" },
];

export const advisors: Advisor[] = [
  { id: "adv-1", name: "Dr. Sara Ahmed", email: "sara@fypms.demo", designation: "Associate Professor", department: "Computer Science", specialization: "Machine Learning & NLP", maxGroups: 3, status: "active" },
  { id: "adv-2", name: "Dr. Omar Farooq", email: "omar@fypms.demo", designation: "Assistant Professor", department: "Computer Science", specialization: "Computer Vision", maxGroups: 4, status: "active" },
  { id: "adv-3", name: "Dr. Hina Yousuf", email: "hina@fypms.demo", designation: "Assistant Professor", department: "Software Engineering", specialization: "Distributed Systems", maxGroups: 3, status: "active" },
  { id: "adv-4", name: "Dr. Bilal Chaudhry", email: "bilal.c@fypms.demo", designation: "Lecturer", department: "Computer Science", specialization: "Software Engineering", maxGroups: 2, status: "active" },
];

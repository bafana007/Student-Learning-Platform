import hashlib
import secrets
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()


class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str
    role: str


class LoginRequest(BaseModel):
    email: str
    password: str


class ProfileUpdate(BaseModel):
    name: str


class CourseCreate(BaseModel):
    title: str
    department: str
    level: str
    term: str
    credits: int = Field(ge=1, le=60)
    description: str
    color: str = 'violet'
    modules: list[str] = Field(default_factory=list)


class AssignmentCreate(BaseModel):
    title: str
    instructions: str
    due_at: date
    points: int = Field(ge=1, le=1000)


class SubmissionCreate(BaseModel):
    answer: str


class GradeUpdate(BaseModel):
    grade: int = Field(ge=0, le=1000)
    feedback: str = ''


class AnnouncementCreate(BaseModel):
    title: str
    body: str


def _course(course_id: str, title: str, department: str, level: str, term: str, credits: int, instructor: str, description: str, color: str, modules: list[str], updated: int = 0) -> dict:
    return {
        'id': course_id,
        'title': title,
        'department': department,
        'level': level,
        'term': term,
        'credits': credits,
        'instructor': instructor,
        'instructor_id': None,
        'description': description,
        'color': color,
        'modules': [{'id': f'{course_id}-m{index + 1}', 'title': module, 'duration': f'{22 + index * 7} min', 'content': f'This lesson introduces {module.lower()}. Work through the key ideas, keep notes on questions you want to explore and connect the material to an example from your studies or everyday life.', 'complete': False} for index, module in enumerate(modules)],
        'updated_at': (datetime.now(timezone.utc) - timedelta(days=updated)).isoformat(),
        'published': True,
    }


COURSES = [
    _course('cs101', 'Introduction to Computer Science', 'Computer Science', 'Year 1', 'Semester 1 · 2027', 16, 'Dr. Maya Patel', 'Build a strong foundation in computational thinking, algorithms and the principles behind modern software.', 'violet', ['Thinking like a computer scientist', 'Algorithms and problem solving', 'Programming fundamentals', 'Data, logic and abstraction', 'Your first software project'], 1),
    _course('eco204', 'Principles of Microeconomics', 'Economics', 'Year 2', 'Semester 1 · 2027', 14, 'Prof. Daniel Mokoena', 'Explore how consumers, businesses and markets make choices when resources are limited.', 'blue', ['Scarcity and choice', 'Supply, demand and equilibrium', 'Elasticity in real markets', 'Production and costs', 'Competition and market power'], 2),
    _course('bio110', 'Cell Biology & Genetics', 'Life Sciences', 'Year 1', 'Semester 1 · 2027', 18, 'Dr. Amara Okafor', 'Discover how cells work, how genetic information is passed on and why these discoveries matter.', 'green', ['The chemistry of life', 'Cell structure and function', 'DNA, genes and chromosomes', 'Inheritance and variation', 'Modern genetics in society'], 1),
    _course('psy220', 'Cognitive Psychology', 'Psychology', 'Year 2', 'Semester 1 · 2027', 12, 'Dr. Leah Jacobs', 'Investigate how people perceive, remember, learn and make decisions in everyday life.', 'coral', ['Attention and perception', 'Memory systems', 'Language and thought', 'Decision making', 'Cognition in context'], 4),
    _course('sta150', 'Statistics for the Social Sciences', 'Mathematics', 'Year 1', 'Semester 1 · 2027', 14, 'Prof. Sipho Ndlovu', 'Learn to make sense of data, evaluate evidence and communicate statistical findings with confidence.', 'amber', ['Data and distributions', 'Describing a sample', 'Probability essentials', 'Confidence intervals', 'Testing a research question'], 3),
    _course('his301', 'African History: People & Power', 'Humanities', 'Year 3', 'Semester 1 · 2027', 12, 'Dr. Nandi Khumalo', 'Study the people, ideas and movements that have shaped societies across the African continent.', 'rose', ['Reading historical sources', 'Trade, migration and exchange', 'Colonialism and resistance', 'Liberation movements', 'Memory and public history'], 2),
    _course('bus210', 'Foundations of Entrepreneurship', 'Business', 'Year 2', 'Semester 1 · 2027', 16, 'Prof. Theo van der Merwe', 'Develop, test and communicate a practical venture idea using human-centred business tools.', 'cyan', ['Finding a meaningful problem', 'Customers and value propositions', 'Testing assumptions', 'Business models and finances', 'Pitching your venture'], 1),
    _course('env101', 'Climate Change & Sustainability', 'Environmental Studies', 'Year 1', 'Semester 1 · 2027', 10, 'Dr. Aisha Dlamini', 'Understand the science of a changing climate and evaluate practical paths towards a more sustainable future.', 'lime', ['Earth systems and climate', 'Evidence and impacts', 'Energy and transition', 'Adaptation and resilience', 'Sustainability in your community'], 5),
]

USERS: dict[str, dict] = {}
SESSIONS: dict[str, str] = {}
ENROLLMENTS: list[dict] = []
ASSIGNMENTS: list[dict] = [
    {'id': 'a-cs101-1', 'course_id': 'cs101', 'title': 'Problem-solving journal', 'instructions': 'Choose a problem from daily life. Break it into smaller steps and describe an algorithm that could solve it.', 'due_at': (date.today() + timedelta(days=3)).isoformat(), 'points': 20},
    {'id': 'a-eco204-1', 'course_id': 'eco204', 'title': 'Market observation', 'instructions': 'Use supply and demand to explain a price change you have noticed. Include one piece of supporting evidence.', 'due_at': (date.today() + timedelta(days=5)).isoformat(), 'points': 30},
    {'id': 'a-bio110-1', 'course_id': 'bio110', 'title': 'Cell structure concept map', 'instructions': 'Create a labelled concept map that connects key cell structures to their functions.', 'due_at': (date.today() + timedelta(days=7)).isoformat(), 'points': 25},
    {'id': 'a-sta150-1', 'course_id': 'sta150', 'title': 'Reading a data story', 'instructions': 'Find a published graph and briefly assess its source, variables and the conclusion it supports.', 'due_at': (date.today() + timedelta(days=9)).isoformat(), 'points': 25},
]
SUBMISSIONS: list[dict] = []
ANNOUNCEMENTS: list[dict] = [
    {'id': 'notice-welcome', 'course_id': 'cs101', 'title': 'Welcome to the new semester', 'body': 'Start with the course orientation module and post one question for your learning group.', 'created_at': datetime.now(timezone.utc).isoformat(), 'instructor': 'Dr. Maya Patel'},
    {'id': 'notice-library', 'course_id': 'eco204', 'title': 'Library research guide is ready', 'body': 'The economics subject guide has new resources for your market observation assignment.', 'created_at': (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(), 'instructor': 'Prof. Daniel Mokoena'},
]


def hash_password(password: str, salt: Optional[bytes] = None) -> tuple[str, str]:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 310_000)
    return salt.hex(), digest.hex()


def public_user(user: dict) -> dict:
    return {key: user[key] for key in ('id', 'name', 'email', 'role')}


def issue_session(user: dict) -> dict:
    token = secrets.token_urlsafe(32)
    SESSIONS[token] = user['email']
    return {'access_token': token, 'token_type': 'bearer', 'user': public_user(user)}


def current_user(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith('Bearer '):
        raise HTTPException(status_code=401, detail='Please sign in to continue.')
    email = SESSIONS.get(authorization[7:])
    user = USERS.get(email) if email else None
    if not user:
        raise HTTPException(status_code=401, detail='Your session has expired. Please sign in again.')
    return user


def require_role(role: str):
    def role_guard(user: dict = Depends(current_user)):
        if user['role'] != role:
            raise HTTPException(status_code=403, detail=f'A {role} account is required for this action.')
        return user
    return role_guard


def owned_course(course_id: str, user: dict) -> dict:
    course = next((item for item in COURSES if item['id'] == course_id), None)
    if not course:
        raise HTTPException(status_code=404, detail='Course not found.')
    if course.get('instructor_id') != user['id']:
        raise HTTPException(status_code=403, detail='You can only manage courses you teach.')
    return course


def optional_user(authorization: Optional[str] = Header(default=None)) -> Optional[dict]:
    if not authorization or not authorization.startswith('Bearer '):
        return None
    email = SESSIONS.get(authorization[7:])
    return USERS.get(email) if email else None


def enrolled_course_ids(user: dict) -> set[str]:
    return {item['course_id'] for item in ENROLLMENTS if item['student_id'] == user['id']}


def course_summary(course: dict, user: Optional[dict] = None) -> dict:
    enrollment_count = sum(item['course_id'] == course['id'] for item in ENROLLMENTS)
    enrollment = next((item for item in ENROLLMENTS if user and item['course_id'] == course['id'] and item['student_id'] == user['id']), None)
    completed_modules = enrollment['completed_modules'] if enrollment else []
    modules = [{**module, 'complete': module['id'] in completed_modules} for module in course['modules']]
    return {
        **course,
        'modules': modules,
        'enrollment_count': enrollment_count,
        'is_enrolled': enrollment is not None,
        'progress': round(len(completed_modules) / max(len(modules), 1) * 100),
        'assignment_count': sum(item['course_id'] == course['id'] for item in ASSIGNMENTS),
    }


def assignment_view(assignment: dict, user: dict) -> dict:
    course = next(item for item in COURSES if item['id'] == assignment['course_id'])
    submission = next((item for item in SUBMISSIONS if item['assignment_id'] == assignment['id'] and item['student_id'] == user['id']), None)
    return {**assignment, 'course_title': course['title'], 'submission': submission}


app = FastAPI(title='Campus Learning Platform API', version='1.0.0')
origins = [item.strip() for item in __import__('os').getenv('FRONTEND_ORIGINS', 'http://localhost:5173').split(',')]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=['*'], allow_headers=['*'])


@app.get('/api/health')
def health():
    return {'status': 'ok', 'service': 'Campus Learning Platform API'}


@app.post('/api/auth/register')
def register_account(payload: RegisterRequest):
    name = payload.name.strip()
    email = payload.email.strip().lower()
    role = payload.role.strip().lower()
    if len(name) < 2 or '@' not in email or '.' not in email.rsplit('@', 1)[-1]:
        raise HTTPException(status_code=400, detail='Enter a valid name and email address.')
    if len(payload.password) < 8:
        raise HTTPException(status_code=400, detail='Password must be at least 8 characters long.')
    if role not in ('student', 'instructor'):
        raise HTTPException(status_code=400, detail='Choose a student or instructor account.')
    if email in USERS:
        raise HTTPException(status_code=409, detail='An account with this email already exists. Please sign in.')
    salt, password_hash = hash_password(payload.password)
    user = {'id': str(uuid.uuid4()), 'name': name, 'email': email, 'role': role, 'salt': salt, 'password_hash': password_hash}
    USERS[email] = user
    return issue_session(user)


@app.post('/api/auth/login')
def login_account(payload: LoginRequest):
    user = USERS.get(payload.email.strip().lower())
    if not user:
        raise HTTPException(status_code=401, detail='Email or password is incorrect.')
    _, candidate_hash = hash_password(payload.password, bytes.fromhex(user['salt']))
    if not secrets.compare_digest(candidate_hash, user['password_hash']):
        raise HTTPException(status_code=401, detail='Email or password is incorrect.')
    return issue_session(user)


@app.get('/api/auth/me')
def get_account(user: dict = Depends(current_user)):
    return public_user(user)


@app.patch('/api/auth/profile')
def update_profile(payload: ProfileUpdate, user: dict = Depends(current_user)):
    name = payload.name.strip()
    if len(name) < 2:
        raise HTTPException(status_code=400, detail='Name must be at least 2 characters long.')
    user['name'] = name
    return public_user(user)


@app.post('/api/auth/logout')
def logout_account(authorization: Optional[str] = Header(default=None)):
    if authorization and authorization.startswith('Bearer '):
        SESSIONS.pop(authorization[7:], None)
    return {'status': 'ok'}


@app.get('/api/courses')
def list_courses(q: str = '', department: str = '', user: Optional[dict] = Depends(optional_user)):
    query = q.strip().lower()
    results = [
        course for course in COURSES
        if course['published']
        and (not query or query in f"{course['title']} {course['department']} {course['instructor']} {course['description']}".lower())
        and (not department or course['department'] == department)
    ]
    return [course_summary(course, user) for course in results]


@app.get('/api/courses/{course_id}')
def get_course(course_id: str, user: Optional[dict] = Depends(optional_user)):
    course = next((item for item in COURSES if item['id'] == course_id and item['published']), None)
    if not course:
        raise HTTPException(status_code=404, detail='Course not found.')
    return course_summary(course, user)


@app.post('/api/courses')
def create_course(payload: CourseCreate, user: dict = Depends(require_role('instructor'))):
    title = payload.title.strip()
    description = payload.description.strip()
    modules = [module.strip() for module in payload.modules if module.strip()]
    if len(title) < 4 or len(payload.department.strip()) < 2 or len(payload.term.strip()) < 3 or len(description) < 30 or not modules:
        raise HTTPException(status_code=400, detail='Add a course title, a detailed description and at least one module.')
    course = {
        'id': str(uuid.uuid4()),
        'title': title,
        'department': payload.department.strip(),
        'level': payload.level,
        'term': payload.term.strip(),
        'credits': payload.credits,
        'instructor': user['name'],
        'instructor_id': user['id'],
        'description': description,
        'color': payload.color,
        'modules': [{'id': str(uuid.uuid4()), 'title': module, 'duration': '30 min', 'content': f'This lesson introduces {module.lower()}. Work through the key ideas, keep notes on questions you want to explore and connect the material to an example from your studies or everyday life.', 'complete': False} for module in modules],
        'updated_at': datetime.now(timezone.utc).isoformat(),
        'published': True,
    }
    COURSES.insert(0, course)
    return course_summary(course, user)


@app.patch('/api/courses/{course_id}')
def update_course(course_id: str, payload: CourseCreate, user: dict = Depends(require_role('instructor'))):
    course = owned_course(course_id, user)
    modules = [module.strip() for module in payload.modules if module.strip()]
    if len(payload.title.strip()) < 4 or len(payload.department.strip()) < 2 or len(payload.term.strip()) < 3 or len(payload.description.strip()) < 30 or not modules:
        raise HTTPException(status_code=400, detail='Add a course title, a detailed description and at least one module.')
    course.update({
        'title': payload.title.strip(), 'department': payload.department.strip(), 'level': payload.level,
        'term': payload.term.strip(), 'credits': payload.credits, 'description': payload.description.strip(),
        'color': payload.color, 'modules': [{'id': str(uuid.uuid4()), 'title': module, 'duration': '30 min', 'content': f'This lesson introduces {module.lower()}. Work through the key ideas, keep notes on questions you want to explore and connect the material to an example from your studies or everyday life.', 'complete': False} for module in modules],
        'updated_at': datetime.now(timezone.utc).isoformat(),
    })
    return course_summary(course, user)


@app.post('/api/courses/{course_id}/enroll')
def enroll(course_id: str, user: dict = Depends(require_role('student'))):
    if not any(course['id'] == course_id and course['published'] for course in COURSES):
        raise HTTPException(status_code=404, detail='Course not found.')
    if any(item['course_id'] == course_id and item['student_id'] == user['id'] for item in ENROLLMENTS):
        raise HTTPException(status_code=409, detail='You are already enrolled in this course.')
    record = {'id': str(uuid.uuid4()), 'course_id': course_id, 'student_id': user['id'], 'enrolled_at': datetime.now(timezone.utc).isoformat(), 'progress': 0, 'completed_modules': []}
    ENROLLMENTS.append(record)
    return record


@app.post('/api/courses/{course_id}/modules/{module_id}/complete')
def complete_module(course_id: str, module_id: str, user: dict = Depends(require_role('student'))):
    course = next((item for item in COURSES if item['id'] == course_id and item['published']), None)
    if not course:
        raise HTTPException(status_code=404, detail='Course not found.')
    enrollment = next((item for item in ENROLLMENTS if item['course_id'] == course_id and item['student_id'] == user['id']), None)
    if not enrollment:
        raise HTTPException(status_code=403, detail='Enroll in this course before completing modules.')
    if not any(module['id'] == module_id for module in course['modules']):
        raise HTTPException(status_code=404, detail='Module not found.')
    if module_id not in enrollment['completed_modules']:
        enrollment['completed_modules'].append(module_id)
    enrollment['progress'] = round(len(enrollment['completed_modules']) / max(len(course['modules']), 1) * 100)
    return course_summary(course, user)


@app.get('/api/dashboard')
def dashboard(user: dict = Depends(current_user)):
    if user['role'] == 'student':
        course_ids = enrolled_course_ids(user)
        my_courses = [course_summary(course, user) for course in COURSES if course['id'] in course_ids]
        assignments = [assignment_view(item, user) for item in ASSIGNMENTS if item['course_id'] in course_ids]
        assignments.sort(key=lambda item: item['due_at'])
        announcements = [item for item in ANNOUNCEMENTS if item['course_id'] in course_ids]
        announcements.sort(key=lambda item: item['created_at'], reverse=True)
        return {'user': public_user(user), 'courses': my_courses, 'assignments': assignments, 'announcements': announcements[:5], 'course_count': len(my_courses), 'pending_count': sum(not item['submission'] for item in assignments), 'completed_count': sum(bool(item['submission'] and item['submission'].get('grade') is not None) for item in assignments)}
    my_courses = [course_summary(course, user) for course in COURSES if course.get('instructor_id') == user['id']]
    course_ids = {course['id'] for course in my_courses}
    submissions = [item for item in SUBMISSIONS if item['course_id'] in course_ids]
    return {'user': public_user(user), 'courses': my_courses, 'assignments': [], 'announcements': [], 'course_count': len(my_courses), 'student_count': sum(item['course_id'] in course_ids for item in ENROLLMENTS), 'submission_count': sum(item.get('grade') is None for item in submissions)}


@app.get('/api/assignments')
def list_assignments(user: dict = Depends(current_user)):
    if user['role'] == 'student':
        course_ids = enrolled_course_ids(user)
        return [assignment_view(item, user) for item in ASSIGNMENTS if item['course_id'] in course_ids]
    course_ids = {course['id'] for course in COURSES if course.get('instructor_id') == user['id']}
    return [{**item, 'course_title': next(course['title'] for course in COURSES if course['id'] == item['course_id'])} for item in ASSIGNMENTS if item['course_id'] in course_ids]


@app.post('/api/courses/{course_id}/assignments')
def create_assignment(course_id: str, payload: AssignmentCreate, user: dict = Depends(require_role('instructor'))):
    owned_course(course_id, user)
    title = payload.title.strip()
    instructions = payload.instructions.strip()
    if len(title) < 4 or len(instructions) < 20 or payload.due_at < date.today():
        raise HTTPException(status_code=400, detail='Add assignment instructions and choose a due date today or later.')
    assignment = {'id': str(uuid.uuid4()), 'course_id': course_id, 'title': title, 'instructions': instructions, 'due_at': payload.due_at.isoformat(), 'points': payload.points}
    ASSIGNMENTS.append(assignment)
    return assignment


@app.post('/api/assignments/{assignment_id}/submissions')
def submit_assignment(assignment_id: str, payload: SubmissionCreate, user: dict = Depends(require_role('student'))):
    assignment = next((item for item in ASSIGNMENTS if item['id'] == assignment_id), None)
    if not assignment:
        raise HTTPException(status_code=404, detail='Assignment not found.')
    if assignment['course_id'] not in enrolled_course_ids(user):
        raise HTTPException(status_code=403, detail='Enroll in this course before submitting work.')
    answer = payload.answer.strip()
    if len(answer) < 10:
        raise HTTPException(status_code=400, detail='Your response must contain at least 10 characters.')
    existing = next((item for item in SUBMISSIONS if item['assignment_id'] == assignment_id and item['student_id'] == user['id']), None)
    if existing and existing.get('grade') is not None:
        raise HTTPException(status_code=409, detail='This submission has already been graded.')
    now = datetime.now(timezone.utc).isoformat()
    if existing:
        existing.update({'answer': answer, 'submitted_at': now, 'grade': None, 'feedback': ''})
        submission = existing
    else:
        submission = {'id': str(uuid.uuid4()), 'assignment_id': assignment_id, 'course_id': assignment['course_id'], 'student_id': user['id'], 'student_name': user['name'], 'answer': answer, 'submitted_at': now, 'grade': None, 'feedback': ''}
        SUBMISSIONS.append(submission)
    return submission


@app.get('/api/instructor/submissions')
def instructor_submissions(user: dict = Depends(require_role('instructor'))):
    course_ids = {course['id'] for course in COURSES if course.get('instructor_id') == user['id']}
    result = []
    for submission in SUBMISSIONS:
        if submission['course_id'] in course_ids:
            assignment = next(item for item in ASSIGNMENTS if item['id'] == submission['assignment_id'])
            course = next(item for item in COURSES if item['id'] == submission['course_id'])
            result.append({**submission, 'assignment_title': assignment['title'], 'course_title': course['title']})
    return sorted(result, key=lambda item: item['submitted_at'], reverse=True)


@app.patch('/api/submissions/{submission_id}/grade')
def grade_submission(submission_id: str, payload: GradeUpdate, user: dict = Depends(require_role('instructor'))):
    submission = next((item for item in SUBMISSIONS if item['id'] == submission_id), None)
    if not submission:
        raise HTTPException(status_code=404, detail='Submission not found.')
    course = owned_course(submission['course_id'], user)
    assignment = next(item for item in ASSIGNMENTS if item['id'] == submission['assignment_id'])
    if payload.grade > assignment['points']:
        raise HTTPException(status_code=400, detail=f'Grade cannot exceed {assignment["points"]} points.')
    submission.update({'grade': payload.grade, 'feedback': payload.feedback.strip(), 'graded_at': datetime.now(timezone.utc).isoformat(), 'course_title': course['title']})
    return submission


@app.get('/api/announcements')
def list_announcements(user: dict = Depends(current_user)):
    if user['role'] == 'student':
        course_ids = enrolled_course_ids(user)
    else:
        course_ids = {course['id'] for course in COURSES if course.get('instructor_id') == user['id']}
    return sorted([item for item in ANNOUNCEMENTS if item['course_id'] in course_ids], key=lambda item: item['created_at'], reverse=True)


@app.post('/api/courses/{course_id}/announcements')
def create_announcement(course_id: str, payload: AnnouncementCreate, user: dict = Depends(require_role('instructor'))):
    course = owned_course(course_id, user)
    title = payload.title.strip()
    body = payload.body.strip()
    if len(title) < 4 or len(body) < 10:
        raise HTTPException(status_code=400, detail='Add an announcement title and message.')
    announcement = {'id': str(uuid.uuid4()), 'course_id': course_id, 'title': title, 'body': body, 'instructor': user['name'], 'created_at': datetime.now(timezone.utc).isoformat()}
    ANNOUNCEMENTS.insert(0, announcement)
    return announcement

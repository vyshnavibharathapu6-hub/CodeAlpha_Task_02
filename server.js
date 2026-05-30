const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const app = express();

// Configuration Setup
app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: 'devconnect-secret-key',
    resave: false,
    saveUninitialized: false
}));

// Local MongoDB Connection
mongoose.connect('mongodb://localhost:27017/devconnectDB')
    .then(() => console.log('MongoDB connected successfully for DevConnect!'))
    .catch(err => console.log('Database Error:', err));

// --- Database Schemas ---
const postSchema = new mongoose.Schema({
    username: String,
    content: String,
    tag: String,
    likes: { type: Number, default: 0 },
    comments: [{
        username: String,
        text: String,
        createdAt: { type: Date, default: Date.now }
    }],
    createdAt: { type: Date, default: Date.now }
});
const Post = mongoose.model('Post', postSchema);

const userSchema = new mongoose.Schema({
    username: { type: String, unique: true, required: true },
    password: { type: String, required: true },
    skills: { type: String, default: "HTML, CSS, JavaScript, Node.js" },
    bio: { type: String, default: "Full Stack Developer Intern | Building cool things." },
    connections: { type: Number, default: 42 }
});
const User = mongoose.model('User', userSchema);

// --- Auth Middleware ---
function requireLogin(req, res, next) {
    if (!req.session.userId) return res.redirect('/auth');
    next();
}

// --- Routes ---
app.get('/auth', (req, res) => res.render('auth'));

app.post('/register', async (req, res) => {
    try {
        const hashedPassword = await bcrypt.hash(req.body.password, 10);
        const newUser = new User({ username: req.body.username, password: hashedPassword });
        await newUser.save();
        res.redirect('/auth');
    } catch {
        res.send('<h3>Username already taken. <a href="/auth">Try again</a></h3>');
    }
});

app.post('/login', async (req, res) => {
    const user = await User.findOne({ username: req.body.username });
    if (user && await bcrypt.compare(req.body.password, user.password)) {
        req.session.userId = user._id;
        req.session.username = user.username;
        res.redirect('/');
    } else {
        res.send('<h3>Invalid credentials. <a href="/auth">Try again</a></h3>');
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/auth');
});

// Main Feed Route (Supports filtering by tag via query param)
app.get('/', requireLogin, async (req, res) => {
    const currentUser = await User.findById(req.session.userId);
    let query = {};
    if (req.query.tag) {
        query.tag = req.query.tag;
    }
    const posts = await Post.find(query).sort({ createdAt: -1 });
    res.render('index', { posts, user: currentUser, selectedTag: req.query.tag || '' });
});

// Profile Dashboard Route
app.get('/profile', requireLogin, async (req, res) => {
    const currentUser = await User.findById(req.session.userId);
    const myPosts = await Post.find({ username: currentUser.username }).sort({ createdAt: -1 });
    res.render('profile', { user: currentUser, posts: myPosts });
});

// Update Profile Details
app.post('/profile/update', requireLogin, async (req, res) => {
    await User.findByIdAndUpdate(req.session.userId, {
        bio: req.body.bio,
        skills: req.body.skills
    });
    res.redirect('/profile');
});

// Submit a New Dev Post
app.post('/post', requireLogin, async (req, res) => {
    const newPost = new Post({
        username: req.session.username,
        content: req.body.content,
        tag: req.body.tag
    });
    await newPost.save();
    res.redirect('/');
});

// Like a Post (Increments instantly)
app.post('/like/:id', requireLogin, async (req, res) => {
    await Post.findByIdAndUpdate(req.params.id, { $inc: { likes: 1 } });
    res.redirect('back');
});

// Comment on a Post
app.post('/comment/:id', requireLogin, async (req, res) => {
    await Post.findByIdAndUpdate(req.params.id, {
        $push: {
            comments: {
                username: req.session.username,
                text: req.body.commentText
            }
        }
    });
    res.redirect('back');
});

// Seed Initial Data
async function seedFeed() {
    const count = await Post.countDocuments();
    if(count === 0) {
        await Post.create([
            { username: "AlphaCoder", content: "Just finished building an amazing full-stack e-commerce dashboard using EJS templates and MongoDB! Clean UI architecture makes a massive difference.", tag: "webdev", likes: 12 },
            { username: "DataWizard", content: "Exploring statistical plotting parameters using Seaborn in Python today. Data visualization is foundational for machine learning tuning pipelines.", tag: "python", likes: 8 }
        ]);
        console.log("DevConnect platform feed seeded successfully.");
    }
}
seedFeed();

app.listen(3000, () => console.log('DevConnect live at: http://localhost:3000/auth'));
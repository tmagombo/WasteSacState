
const teamList = [
    {   
        name: "Arthur Jara Garcia",
        role: "Frontend",
        email: "ajaragarcia@csus.edu",
        image: "MemberPhotos/ArthurJ.jpeg"
    },
    {
        name: "Declan Morgan",
        role: "Frontend",
        email: "declanmorgan2@csus.edu",
        image: "MemberPhotos/DeclanM.jpg"
    },
    {
        name: "Wen Yu",
        role: "Frontend",
        email: "wenyu@csus.edu",
        image: "MemberPhotos/WenY.jpg"
    },
];

const teamContainer = document.getElementById("teamContainer");

teamList.forEach(team => {
    teamContainer.innerHTML += `
        <div class="team">
            <img src="${team.image}" alt="${team.name}">
            <h2 class="name">${team.name}</h2>
            <p class="role">${team.role}</p>
            <p class="email">${team.email}</p>
        </div>
    `;
    
});
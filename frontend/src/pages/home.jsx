import React, { useContext, useState } from 'react'
import withAuth from '../utils/withAuth'
import { useNavigate } from 'react-router-dom'
import "../App.css";
import { Button, TextField } from '@mui/material';
import RestoreIcon from '@mui/icons-material/Restore';
import { AuthContext } from '../contexts/AuthContext';

function HomeComponent() {
    let navigate = useNavigate();
    const [meetingCode, setMeetingCode] = useState("");

    const { addToUserHistory } = useContext(AuthContext);

    let handleJoinVideoCall = async () => {
        if (!meetingCode.trim()) return;
        await addToUserHistory(meetingCode.trim())
        navigate(`/${meetingCode.trim()}`)
    }

    return (
        <div className="homePageWrapper">
            <div className="navBar">
                <div className="navLeft">
                    <h2>Link<span style={{ color: "#f97316" }}>Room</span></h2>
                </div>

                <div className="navRight">
                    <div className="historyBtn" onClick={() => navigate("/history")} role="button" tabIndex={0}>
                        <RestoreIcon fontSize="small" />
                        <p>History</p>
                    </div>

                    <Button
                        variant="outlined"
                        color="inherit"
                        sx={{ textTransform: 'none', borderRadius: 2, fontWeight: 600 }}
                        onClick={() => {
                            localStorage.removeItem("token")
                            navigate("/auth")
                        }}
                    >
                        Logout
                    </Button>
                </div>
            </div>

            <div className="meetContainer">
                <div className="leftPanel">
                    <div>
                        <h2>Your space to connect, share, and communicate.</h2>
                        <p className="homeSubtitle">Enter a meeting code below to start or join a video room instantly.</p>

                        <form
                            className="inputRow"
                            onSubmit={(e) => {
                                e.preventDefault();
                                handleJoinVideoCall();
                            }}
                        >
                            <TextField
                                value={meetingCode}
                                onChange={e => setMeetingCode(e.target.value)}
                                id="outlined-basic"
                                label="Meeting Code"
                                variant="outlined"
                                fullWidth
                            />
                            <Button
                                type="submit"
                                variant='contained'
                                className='joinButton'
                            >
                                Join
                            </Button>
                        </form>
                    </div>
                </div>

                <div className='rightPanel'>
                    <img srcSet='/logo3.png' alt="logo" />
                </div>
            </div>
        </div>
    )
}

export default withAuth(HomeComponent)

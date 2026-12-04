import React, { useContext, useEffect, useState } from 'react'
import { AuthContext } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom';
import "../App.css";
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import HomeIcon from '@mui/icons-material/Home';
import { IconButton } from '@mui/material';
export default function History() {


    const { getHistoryOfUser } = useContext(AuthContext);

    const [meetings, setMeetings] = useState([])


    const routeTo = useNavigate();

    useEffect(() => {
        const fetchHistory = async () => {
            try {
                const history = await getHistoryOfUser();
                setMeetings(history);
            } catch {
                // IMPLEMENT SNACKBAR
            }
        }

        fetchHistory();
    }, [])

    let formatDate = (dateString) => {

        const date = new Date(dateString);
        const day = date.getDate().toString().padStart(2, "0");
        const month = (date.getMonth() + 1).toString().padStart(2, "0")
        const year = date.getFullYear();

        return `${day}/${month}/${year}`

    }

    return (
        <div className="historyContainer">
            <div className="historyHeader">
                <IconButton onClick={() => routeTo("/home")}>
                    <HomeIcon />
                </IconButton>
                <h2>Meeting History</h2>
            </div>

            {meetings.length !== 0 ? (
                <div className="historyGrid">
                    {meetings.map((e, i) => (
                        <Card key={i} className="historyCard" variant="outlined">
                            <CardContent>
                                <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#f97316', mb: 0.5 }}>
                                    MEETING CODE
                                </Typography>
                                <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
                                    {e.meetingCode}
                                </Typography>
                                <Typography sx={{ fontSize: 14 }} color="text.secondary">
                                    Date: {formatDate(e.date)}
                                </Typography>
                            </CardContent>
                            <CardActions sx={{ px: 2, pb: 2 }}>
                                <Button
                                    size="small"
                                    variant="contained"
                                    sx={{ textTransform: 'none', borderRadius: 2 }}
                                    onClick={() => routeTo(`/${e.meetingCode}`)}
                                >
                                    Rejoin
                                </Button>
                            </CardActions>
                        </Card>
                    ))}
                </div>
            ) : (
                <p className="historyEmpty">No meetings joined yet.</p>
            )}
        </div>
    )
}

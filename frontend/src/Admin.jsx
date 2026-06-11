import { useEffect, useState } from "react";

function Admin() {

    const [logs, setLogs] = useState([]);

  useEffect(() => {

    fetch(
      "http://127.0.0.1:8000/logs"
    )
    .then(res => res.json())
    .then(data => {

      setLogs(data.logs);

    })
    .catch(err =>
      console.log(err)
    );

  }, []);


  return (

    <div>

      <h1>
        🧑‍💼 Interview Admin Panel
      </h1>


      {logs.map((log,index)=>(

        <div
          key={index}
          style={{
            border:"1px solid gray",
            padding:"15px",
            margin:"15px"
          }}
        >

          <h3>
            {log.role}
          </h3>


          <p>
            Difficulty:
            {log.difficulty}
          </p>


          <h4>
            Score:
            {log.score}
          </h4>


          <p>
            Technical:
            {log.technical}
          </p>


          <p>
            Communication:
            {log.communication}
          </p>


          <h4>
            Summary
          </h4>

          <p>
            {log.summary}
          </p>


          <h4>
            Strengths
          </h4>

          <ul>
          {
            log.strengths.map(
              (s,i)=>
              <li key={i}>
                {s}
              </li>
            )
          }
          </ul>


          <h4>
            Weaknesses
          </h4>

          <ul>
          {
            log.weaknesses.map(
              (w,i)=>
              <li key={i}>
                {w}
              </li>
            )
          }
          </ul>


        </div>

      ))}

    </div>

  );

}


export default Admin;